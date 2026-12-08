use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicU64, Ordering},
    },
    time::Duration,
};

use serde_json::{Value, json};
use tokio::{
    io::{AsyncRead, AsyncWrite, AsyncWriteExt, BufReader},
    sync::{mpsc, oneshot},
};

#[derive(Debug, PartialEq)]
pub enum RpcError {
    Closed,
    Timeout { method: String },
    Remote { code: i64, message: String },
}

#[derive(Debug)]
pub enum Incoming {
    Request { id: Value, method: String, params: Value },
    Notification { method: String, params: Value },
}

type Reply = Result<Value, RpcError>;

struct Shared {
    pending: Mutex<HashMap<u64, oneshot::Sender<Reply>>>,
    alive: AtomicBool,
}

impl Shared {
    fn resolve(&self, id: &Value, mut msg: Value) {
        let Some(waiter) = id.as_u64().and_then(|n| self.pending.lock().ok()?.remove(&n)) else { return };
        let reply = match msg.get("error").filter(|e| !e.is_null()) {
            Some(e) => Err(RpcError::Remote { code: e["code"].as_i64().unwrap_or(0), message: e["message"].as_str().unwrap_or_default().to_owned() }),
            None => Ok(msg.get_mut("result").map(Value::take).unwrap_or(Value::Null)),
        };
        let _ = waiter.send(reply);
    }

    fn close(&self) {
        self.alive.store(false, Ordering::SeqCst);
        if let Ok(mut pending) = self.pending.lock() {
            for (_, waiter) in pending.drain() {
                let _ = waiter.send(Err(RpcError::Closed));
            }
        }
    }

    fn forget(&self, id: u64) {
        if let Ok(mut pending) = self.pending.lock() {
            pending.remove(&id);
        }
    }
}

struct Forget<'a>(&'a Shared, u64);

impl Drop for Forget<'_> {
    fn drop(&mut self) {
        self.0.forget(self.1);
    }
}

pub struct Rpc {
    writer: tokio::sync::Mutex<Box<dyn AsyncWrite + Send + Unpin>>,
    shared: Arc<Shared>,
    next_id: AtomicU64,
}

impl Rpc {
    pub fn spawn(
        writer: impl AsyncWrite + Send + Unpin + 'static,
        reader: impl AsyncRead + Send + Unpin + 'static,
    ) -> (Arc<Rpc>, mpsc::UnboundedReceiver<Incoming>) {
        let shared = Arc::new(Shared { pending: Mutex::default(), alive: AtomicBool::new(true) });
        let (tx, rx) = mpsc::unbounded_channel();
        let state = shared.clone();
        tokio::spawn(async move {
            let mut reader = BufReader::new(reader);
            let mut buf = Vec::new();
            while let Some(line) = crate::process::read_line_lossy(&mut reader, &mut buf).await {
                let Ok(mut msg) = serde_json::from_str::<Value>(&line) else { continue };
                let method = msg.get("method").and_then(Value::as_str).map(str::to_owned);
                let id = msg.get("id").cloned();
                match (method, id) {
                    (Some(method), id) => {
                        let params = msg.get_mut("params").map(Value::take).unwrap_or(Value::Null);
                        let _ = tx.send(match id {
                            Some(id) => Incoming::Request { id, method, params },
                            None => Incoming::Notification { method, params },
                        });
                    }
                    (None, Some(id)) => state.resolve(&id, msg),
                    (None, None) => {}
                }
            }
            state.close();
        });
        let rpc = Rpc { writer: tokio::sync::Mutex::new(Box::new(writer)), shared, next_id: AtomicU64::new(1) };
        (Arc::new(rpc), rx)
    }

    pub fn is_alive(&self) -> bool {
        self.shared.alive.load(Ordering::SeqCst)
    }

    pub async fn request(&self, method: &str, params: Value, timeout: Duration) -> Result<Value, RpcError> {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        {
            // Conferido com a lista travada: um pedido feito no fechamento não espera o prazo inteiro.
            let mut pending = self.shared.pending.lock().map_err(|_| RpcError::Closed)?;
            if !self.is_alive() {
                return Err(RpcError::Closed);
            }
            pending.insert(id, tx);
        }
        // Sai da lista em qualquer saída, também quando quem pediu desiste no meio (o `select!` de um cancelamento).
        let _pending = Forget(&self.shared, id);
        // O prazo cobre a escrita: um processo que não lê o stdin enche o pipe e trava o `writer`.
        let exchange = async {
            self.write(&json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params })).await?;
            rx.await.map_err(|_| RpcError::Closed)?
        };
        tokio::time::timeout(timeout, exchange).await.unwrap_or_else(|_| Err(RpcError::Timeout { method: method.to_owned() }))
    }

    pub async fn notify(&self, method: &str, params: Value) -> Result<(), RpcError> {
        let mut msg = json!({ "jsonrpc": "2.0", "method": method });
        if !params.is_null() {
            msg["params"] = params;
        }
        self.write(&msg).await
    }

    pub async fn respond(&self, id: Value, result: Value) -> Result<(), RpcError> {
        self.write(&json!({ "jsonrpc": "2.0", "id": id, "result": result })).await
    }

    pub async fn respond_error(&self, id: Value, code: i64, message: &str) -> Result<(), RpcError> {
        self.write(&json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })).await
    }

    async fn write(&self, msg: &Value) -> Result<(), RpcError> {
        let mut line = serde_json::to_vec(msg).map_err(|_| RpcError::Closed)?;
        line.push(b'\n');
        let mut writer = self.writer.lock().await;
        writer.write_all(&line).await.map_err(|_| RpcError::Closed)?;
        writer.flush().await.map_err(|_| RpcError::Closed)
    }
}

#[cfg(test)]
mod tests {
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader, duplex, split};

    use super::*;

    #[tokio::test]
    async fn routes_replies_requests_and_close() {
        let (ours, theirs) = duplex(4096);
        let (our_read, our_write) = split(ours);
        let (their_read, mut their_write) = split(theirs);
        let (rpc, mut incoming) = Rpc::spawn(our_write, our_read);
        let mut sent = BufReader::new(their_read).lines();

        let call = tokio::spawn({
            let rpc = rpc.clone();
            async move { rpc.request("tools/list", json!({}), Duration::from_secs(5)).await }
        });
        let request: Value = serde_json::from_str(&sent.next_line().await.unwrap().unwrap()).unwrap();
        assert_eq!(request["method"], "tools/list");
        let id = request["id"].clone();

        their_write
            .write_all(b"{\"jsonrpc\":\"2.0\",\"id\":\"x\",\"method\":\"ping\"}\n{\"jsonrpc\":\"2.0\",\"method\":\"log\",\"params\":{\"a\":1}}\n")
            .await
            .unwrap();
        their_write.write_all(format!("{}\n", json!({ "jsonrpc": "2.0", "id": id, "result": { "tools": [] } })).as_bytes()).await.unwrap();
        assert_eq!(call.await.unwrap(), Ok(json!({ "tools": [] })));
        assert!(matches!(incoming.recv().await, Some(Incoming::Request { method, .. }) if method == "ping"));
        assert!(matches!(incoming.recv().await, Some(Incoming::Notification { params, .. }) if params == json!({ "a": 1 })));

        let call = tokio::spawn({
            let rpc = rpc.clone();
            async move { rpc.request("x", Value::Null, Duration::from_secs(5)).await }
        });
        let request: Value = serde_json::from_str(&sent.next_line().await.unwrap().unwrap()).unwrap();
        their_write
            .write_all(format!("{}\n", json!({ "jsonrpc": "2.0", "id": request["id"], "error": { "code": -32000, "message": "auth" } })).as_bytes())
            .await
            .unwrap();
        assert_eq!(call.await.unwrap(), Err(RpcError::Remote { code: -32000, message: "auth".into() }));

        let call = tokio::spawn({
            let rpc = rpc.clone();
            async move { rpc.request("y", Value::Null, Duration::from_secs(60)).await }
        });
        sent.next_line().await.unwrap();
        drop(their_write);
        drop(sent);
        assert_eq!(tokio::time::timeout(Duration::from_secs(5), call).await.unwrap().unwrap(), Err(RpcError::Closed));
        assert!(!rpc.is_alive());
        assert_eq!(rpc.request("z", Value::Null, Duration::from_secs(60)).await, Err(RpcError::Closed));
        assert!(incoming.recv().await.is_none());
    }

    #[tokio::test]
    async fn survives_lines_that_are_not_utf8() {
        let (ours, theirs) = duplex(4096);
        let (our_read, our_write) = split(ours);
        let (their_read, mut their_write) = split(theirs);
        let (rpc, _incoming) = Rpc::spawn(our_write, our_read);
        let mut sent = BufReader::new(their_read).lines();
        let call = tokio::spawn({
            let rpc = rpc.clone();
            async move { rpc.request("x", Value::Null, Duration::from_secs(5)).await }
        });
        let request: Value = serde_json::from_str(&sent.next_line().await.unwrap().unwrap()).unwrap();
        their_write.write_all(b"npm aviso: n\xc6o achei\r\n").await.unwrap();
        their_write.write_all(format!("{}\n", json!({ "jsonrpc": "2.0", "id": request["id"], "result": 1 })).as_bytes()).await.unwrap();
        assert_eq!(call.await.unwrap(), Ok(json!(1)));
        assert!(rpc.is_alive());
    }

    #[tokio::test]
    async fn times_out() {
        let (ours, _theirs) = duplex(4096);
        let (our_read, our_write) = split(ours);
        let (rpc, _incoming) = Rpc::spawn(our_write, our_read);
        assert_eq!(rpc.request("lento", Value::Null, Duration::from_millis(50)).await, Err(RpcError::Timeout { method: "lento".into() }));
    }
}
