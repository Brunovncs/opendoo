//! O modelo só vê o começo do texto: somar à mão daria um total errado com cara de certo.

use std::collections::{BTreeSet, HashMap};

use serde_json::{Value, json};

use super::civil_from_days;

pub fn number(cell: &str) -> Option<f64> {
    let mut s: String = cell.chars().filter(|c| !c.is_whitespace()).collect();
    if s.is_empty() || s.len() > 32 {
        return None;
    }
    let mut negative = false;
    if s.starts_with('(') && s.ends_with(')') {
        negative = true;
        s = s[1..s.len() - 1].to_owned();
    }
    if s.len() > 1 && s[..s.len() - 1].ends_with(|c: char| c.is_ascii_digit()) {
        match s.as_bytes()[s.len() - 1] {
            b'D' | b'd' => {
                negative = true;
                s.pop();
            }
            b'C' | b'c' => {
                s.pop();
            }
            _ => {}
        }
    }
    if let Some(rest) = s.strip_suffix('-') {
        negative = true;
        s = rest.to_owned();
    }
    for _ in 0..2 {
        if let Some(rest) = s.strip_prefix('-') {
            negative = !negative;
            s = rest.to_owned();
        } else if let Some(rest) = s.strip_prefix('+') {
            s = rest.to_owned();
        }
        for currency in ["R$", "US$", "$", "€", "£"] {
            if let Some(rest) = s.strip_prefix(currency) {
                s = rest.to_owned();
            }
        }
    }
    if !s.starts_with(|c: char| c.is_ascii_digit() || c == '.' || c == ',') {
        return None;
    }
    if s.contains(['e', 'E']) {
        return s.parse::<f64>().ok().filter(|n| n.is_finite() && !s.contains(',')).map(|n| if negative { -n } else { n });
    }
    let (dots, commas) = (s.matches('.').count(), s.matches(',').count());
    let grouped = |sep: char| {
        let mut parts = s.split(sep);
        parts.next().is_some_and(|p| (1..=3).contains(&p.len())) && parts.all(|p| p.len() == 3)
    };
    let plain = match (dots, commas) {
        (0, 0) | (1, 0) => s.clone(),
        (_, 0) if grouped('.') => s.replace('.', ""),
        (0, 1) => s.replace(',', "."),
        (0, _) if grouped(',') => s.replace(',', ""),
        (d, c) if d > 0 && c > 0 => {
            if s.rfind(',') > s.rfind('.') {
                s.replace('.', "").replace(',', ".")
            } else {
                s.replace(',', "")
            }
        }
        _ => return None,
    };
    if plain.matches('.').count() > 1 || !plain.chars().all(|c| c.is_ascii_digit() || c == '.') || !plain.chars().any(|c| c.is_ascii_digit()) {
        return None;
    }
    plain.parse::<f64>().ok().map(|n| if negative { -n } else { n })
}

fn round2(n: f64) -> f64 {
    (n * 100.0).round() / 100.0
}

fn letters(mut index: usize) -> String {
    let mut out = vec![];
    loop {
        out.push((b'A' + (index % 26) as u8) as char);
        if index < 26 {
            break;
        }
        index = index / 26 - 1;
    }
    out.iter().rev().collect()
}

fn plain_lower(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ã' => 'a',
            'é' | 'ê' => 'e',
            'í' => 'i',
            'ó' | 'ô' | 'õ' => 'o',
            'ú' | 'ü' => 'u',
            'ç' => 'c',
            c => c,
        })
        .collect()
}

pub type Category = (String, Vec<String>);

const MAX_CATEGORIES: usize = 30;
const MAX_DESCRIPTIONS: usize = 3000;
const SHOWN_DESCRIPTIONS: usize = 15;
const RECURRING_SPREAD: f64 = 1.15;

pub fn categories(args: &Value) -> Vec<Category> {
    let Some(map) = args["categorias"].as_object() else { return vec![] };
    map.iter()
        .take(MAX_CATEGORIES)
        .map(|(name, terms)| {
            let terms = terms.as_array().map(|a| a.iter().filter_map(Value::as_str).map(key).filter(|t| !t.is_empty()).collect()).unwrap_or_default();
            (name.trim().to_owned(), terms)
        })
        .filter(|(name, terms): &(String, Vec<String>)| !name.is_empty() && !terms.is_empty())
        .collect()
}

/// Sem números soltos (datas, parcelas), que mudam de um mês para outro na mesma cobrança.
fn key(text: &str) -> String {
    plain_lower(text).split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty() && !w.chars().all(|c| c.is_ascii_digit())).collect::<Vec<_>>().join(" ")
}

fn month_of(cell: &str) -> Option<String> {
    let cell = cell.trim();
    if let Ok(serial) = cell.parse::<f64>() {
        // O Excel conta os dias desde 30/12/1899; 20000 a 80000 vai de 1954 a 2119.
        return (20_000.0..80_000.0).contains(&serial).then(|| {
            let (y, m, _) = civil_from_days(serial as i64 - 25_569);
            format!("{y:04}-{m:02}")
        });
    }
    let parts: Vec<&str> = cell.split(|c: char| !c.is_ascii_digit()).filter(|p| !p.is_empty()).collect();
    let (year, month) = match parts.as_slice() {
        [y, m, ..] if y.len() == 4 => (y.to_string(), *m),
        [_, m, y, ..] if y.len() == 4 => (y.to_string(), *m),
        [_, m, y, ..] if y.len() == 2 => (format!("20{y}"), *m),
        [d, m] if d.len() <= 2 => ("-".into(), *m),
        _ => return None,
    };
    let month: u32 = month.parse().ok().filter(|m| (1..=12).contains(m))?;
    Some(format!("{year}-{month:02}"))
}

#[derive(Default)]
struct Entry {
    label: String,
    sum: f64,
    count: usize,
    months: BTreeSet<String>,
    min_abs: f64,
    max_abs: f64,
}

#[derive(Default)]
pub struct Ledger {
    entries: HashMap<String, Entry>,
    rest: (f64, usize),
}

impl Ledger {
    pub fn add(&mut self, description: &str, amount: f64, month: Option<String>) {
        let k = key(description);
        if k.is_empty() {
            return;
        }
        if !self.entries.contains_key(&k) && self.entries.len() >= MAX_DESCRIPTIONS {
            self.rest.0 += amount;
            self.rest.1 += 1;
            return;
        }
        let e = self.entries.entry(k).or_insert_with(|| Entry { label: description.trim().to_owned(), min_abs: f64::INFINITY, ..Entry::default() });
        e.sum += amount;
        e.count += 1;
        e.min_abs = e.min_abs.min(amount.abs());
        e.max_abs = e.max_abs.max(amount.abs());
        e.months.extend(month);
    }

    pub fn to_json(&self, categories: &[Category]) -> Option<Value> {
        if self.entries.is_empty() {
            return None;
        }
        let mut biggest: Vec<&Entry> = self.entries.values().collect();
        biggest.sort_by(|a, b| b.sum.abs().total_cmp(&a.sum.abs()).then_with(|| a.label.cmp(&b.label)));
        let by_description: Vec<Value> = biggest
            .iter()
            .take(SHOWN_DESCRIPTIONS)
            .map(|e| json!({ "descricao": e.label, "soma": round2(e.sum), "lancamentos": e.count, "meses": e.months.len() }))
            .collect();
        let mut out = json!({ "maiores_por_descricao": by_description, "descricoes_diferentes": self.entries.len() });
        if self.rest.1 > 0 {
            out["demais"] = json!({ "soma": round2(self.rest.0), "lancamentos": self.rest.1 });
        }

        let mut recurring: Vec<&Entry> = biggest.iter().copied().filter(|e| e.months.len() >= 2 && e.max_abs <= e.min_abs * RECURRING_SPREAD).collect();
        recurring.sort_by(|a, b| a.label.cmp(&b.label));
        if !recurring.is_empty() {
            let monthly: f64 = recurring.iter().map(|e| (e.sum / e.count as f64).abs()).sum();
            out["recorrentes"] = json!({
                "itens": recurring
                    .iter()
                    .map(|e| json!({ "descricao": e.label, "valor_medio": round2(e.sum / e.count as f64), "meses": e.months }))
                    .collect::<Vec<_>>(),
                "total_por_mes": round2(monthly),
                "total_por_ano": round2(monthly * 12.0),
                "criterio": tr!(
                    "the same description in 2 or more months, with amounts up to 15% apart",
                    "a mesma descrição em 2 ou mais meses, com valores até 15% diferentes",
                    "la misma descripción en 2 o más meses, con valores hasta un 15% distintos",
                    "la même description sur 2 mois ou plus, avec des montants qui diffèrent de 15 % au maximum",
                    "同一描述出现在 2 个或更多月份中，金额相差不超过 15%",
                    "同じ説明が 2 か月以上にわたって現れ、金額の差が 15% 以内のもの"
                ),
            });
        }

        if !categories.is_empty() {
            let mut sums = vec![(0.0, 0usize); categories.len()];
            let mut loose: Vec<&Entry> = vec![];
            for (k, e) in &self.entries {
                match categories.iter().position(|(_, terms)| terms.iter().any(|t| k.contains(t.as_str()))) {
                    Some(i) => {
                        sums[i].0 += e.sum;
                        sums[i].1 += e.count;
                    }
                    None => loose.push(e),
                }
            }
            loose.sort_by(|a, b| b.sum.abs().total_cmp(&a.sum.abs()).then_with(|| a.label.cmp(&b.label)));
            let mut ranked: Vec<_> = categories.iter().map(|(name, _)| name).zip(&sums).collect();
            ranked.sort_by(|(_, (a, _)), (_, (b, _))| b.abs().total_cmp(&a.abs()));
            out["por_categoria"] = json!(
                ranked.into_iter().map(|(name, (sum, count))| json!({ "categoria": name, "soma": round2(*sum), "lancamentos": count })).collect::<Vec<_>>()
            );
            out["sem_categoria"] = json!({
                "soma": round2(loose.iter().map(|e| e.sum).sum::<f64>()),
                "lancamentos": loose.iter().map(|e| e.count).sum::<usize>(),
                "maiores": loose.iter().take(8).map(|e| e.label.as_str()).collect::<Vec<_>>(),
            });
        }
        Some(out)
    }
}

#[derive(Default, Clone, Copy)]
struct Roles {
    description: Option<usize>,
    date: Option<usize>,
    value: Option<usize>,
    credit: Option<usize>,
    debit: Option<usize>,
}

impl Roles {
    fn of(header: &[String]) -> Self {
        let names: Vec<String> = header.iter().map(|h| plain_lower(h.trim())).collect();
        let find = |keys: &[&str], skip: &[Option<usize>]| (0..names.len()).find(|&i| !skip.contains(&Some(i)) && keys.iter().any(|k| names[i].contains(k)));
        let date = names.iter().position(|h| h.starts_with("data") || h.starts_with("date") || h == "dia");
        let value = find(&["valor", "value", "amount", "quantia", "montante"], &[date]);
        Roles {
            description: find(
                &["descricao", "historico", "lancamento", "estabelecimento", "memo", "description", "payee", "detalhe", "favorecido", "titulo"],
                &[date, value],
            ),
            date,
            value,
            credit: find(&["credito", "credit", "entrada"], &[]),
            debit: find(&["debito", "debit", "saida"], &[]),
        }
    }

    fn amount(&self, numbers: &[Option<f64>]) -> Option<f64> {
        let at = |i: Option<usize>| i.and_then(|i| numbers.get(i).copied().flatten());
        match (self.value, self.credit, self.debit) {
            (Some(v), _, _) => at(Some(v)),
            (None, Some(_), Some(_)) => match (at(self.credit), at(self.debit)) {
                (None, None) => None,
                (c, d) => Some(c.unwrap_or(0.0).abs() - d.unwrap_or(0.0).abs()),
            },
            _ => None,
        }
    }
}

#[derive(Default, Clone)]
struct Column {
    sum: f64,
    count: usize,
    text: usize,
    min: f64,
    max: f64,
    positive: f64,
    negative: f64,
}

impl Column {
    fn add(&mut self, n: f64) {
        if self.count == 0 {
            self.min = n;
            self.max = n;
        }
        self.min = self.min.min(n);
        self.max = self.max.max(n);
        self.sum += n;
        self.count += 1;
        if n >= 0.0 {
            self.positive += n;
        } else {
            self.negative += n;
        }
    }
}

#[derive(Default)]
pub struct Table {
    header: Vec<String>,
    columns: Vec<Column>,
    rows: usize,
    total_rows: usize,
    started: bool,
    roles: Roles,
    ledger: Ledger,
}

fn not_summable(header: &str) -> bool {
    let h = plain_lower(header);
    let words = [
        "data",
        "date",
        "dia",
        "mes",
        "ano",
        "vencimento",
        "cpf",
        "cnpj",
        "cep",
        "telefone",
        "celular",
        "codigo",
        "id",
        "numero",
        "nº",
        "documento",
        "conta",
        "agencia",
        "nota fiscal",
        "parcela",
    ];
    words.iter().any(|w| h == *w || h.starts_with(&format!("{w} ")) || h.starts_with(&format!("{w}.")) || h.starts_with(&format!("{w}_")))
}

impl Table {
    pub fn feed(&mut self, row: &[String]) {
        let numbers: Vec<Option<f64>> = row.iter().map(|c| number(c)).collect();
        if !self.started {
            if numbers.iter().all(Option::is_none) {
                if row.iter().any(|c| !c.trim().is_empty()) {
                    self.header = row.iter().map(|c| c.trim().to_owned()).collect();
                }
                return;
            }
            self.started = true;
            self.roles = Roles::of(&self.header);
        }
        // "Total", "Subtotal", "Saldo anterior": já são somas; contá-las de novo dobraria o resultado.
        let label = row.iter().zip(&numbers).find(|(c, n)| n.is_none() && !c.trim().is_empty()).map(|(c, _)| plain_lower(c.trim()));
        if label.is_some_and(|l| ["total", "subtotal", "saldo"].iter().any(|w| l.starts_with(w))) {
            self.total_rows += 1;
            return;
        }
        self.rows += 1;
        if let (Some(d), Some(amount)) = (self.roles.description, self.roles.amount(&numbers))
            && let Some(description) = row.get(d).filter(|c| !c.trim().is_empty())
        {
            let month = self.roles.date.and_then(|i| row.get(i)).and_then(|c| month_of(c));
            self.ledger.add(description, amount, month);
        }
        for (i, (cell, n)) in row.iter().zip(numbers).enumerate().take(super::docs::MAX_COLUMNS) {
            if self.columns.len() <= i {
                self.columns.resize(i + 1, Column::default());
            }
            match n {
                Some(n) => self.columns[i].add(n),
                None if !cell.trim().is_empty() => self.columns[i].text += 1,
                None => {}
            }
        }
    }

    fn name(&self, i: usize) -> String {
        self.header.get(i).filter(|h| !h.is_empty()).cloned().unwrap_or_else(|| {
            let letter = letters(i);
            tr!(
                format!("column {letter}"),
                format!("coluna {letter}"),
                format!("columna {letter}"),
                format!("colonne {letter}"),
                format!("第 {letter} 列"),
                format!("{letter} 列")
            )
        })
    }

    pub fn to_json(&self, sheet: Option<&str>, categories: &[Category]) -> Option<Value> {
        let numeric: Vec<usize> = (0..self.columns.len()).filter(|&i| self.columns[i].count > 0 && self.columns[i].count >= self.columns[i].text).collect();
        let (summed, ignored): (Vec<usize>, Vec<usize>) = numeric.into_iter().partition(|&i| !not_summable(&self.name(i)));
        if summed.is_empty() {
            return None;
        }
        let columns: Vec<Value> = summed
            .iter()
            .map(|&i| {
                let c = &self.columns[i];
                json!({ "coluna": self.name(i), "soma": round2(c.sum), "contagem": c.count, "minimo": round2(c.min), "maximo": round2(c.max) })
            })
            .collect();
        let find = |keys: &[&str]| summed.iter().copied().find(|&i| keys.iter().any(|k| plain_lower(&self.name(i)).contains(k)));
        let statement = match (
            find(&["valor", "value", "amount", "quantia", "montante"]),
            find(&["credito", "credit", "entrada"]),
            find(&["debito", "debit", "saida"]),
        ) {
            (_, Some(credit), Some(debit)) => {
                let (inflow, outflow) = (self.columns[credit].sum.abs(), -self.columns[debit].sum.abs());
                Some(
                    json!({ "entradas": round2(inflow), "saidas": round2(outflow), "saldo": round2(inflow + outflow), "colunas_usadas": [self.name(credit), self.name(debit)] }),
                )
            }
            (Some(value), _, _) => {
                let c = &self.columns[value];
                Some(
                    json!({ "entradas": round2(c.positive), "saidas": round2(c.negative), "saldo": round2(c.sum), "lancamentos": c.count, "coluna_usada": self.name(value) }),
                )
            }
            _ => None,
        };
        let mut out = json!({ "linhas_somadas": self.rows, "colunas": columns });
        if let Some(name) = sheet {
            out["planilha"] = json!(name);
        }
        if let Some(statement) = statement {
            out["extrato"] = statement;
        }
        if self.total_rows > 0 {
            out["linhas_de_total_ou_saldo_ignoradas"] = json!(self.total_rows);
        }
        if !ignored.is_empty() {
            out["colunas_nao_somadas"] = json!(ignored.iter().map(|&i| self.name(i)).collect::<Vec<_>>());
        }
        if let Some(grouped) = self.ledger.to_json(categories) {
            out["por_descricao"] = grouped;
        }
        Some(out)
    }
}

/// No empate, `;` (o do Excel em português), depois tabulação, depois vírgula.
fn delimiter(text: &str) -> char {
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).take(20).collect();
    let score = |d: char| lines.iter().filter(|l| split_line(l, d).len() > 1).count();
    let mut best = (';', score(';'));
    for d in ['\t', ','] {
        let s = score(d);
        if s > best.1 {
            best = (d, s);
        }
    }
    best.0
}

fn split_line(line: &str, delim: char) -> Vec<String> {
    let mut cells = vec![];
    let mut cell = String::new();
    let mut quoted = false;
    let mut chars = line.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '"' if quoted && chars.peek() == Some(&'"') => {
                cell.push('"');
                chars.next();
            }
            '"' => quoted = !quoted,
            c if c == delim && !quoted => cells.push(std::mem::take(&mut cell)),
            c => cell.push(c),
        }
    }
    cells.push(cell);
    cells
}

pub fn csv_totals(text: &str, categories: &[Category]) -> Option<Value> {
    let delim = delimiter(text);
    let mut table = Table::default();
    for line in text.lines().filter(|l| !l.trim().is_empty()) {
        table.feed(&split_line(line, delim));
    }
    table.to_json(None, categories)
}

/// No OFX antigo a tag nem sempre fecha.
fn tag<'a>(block: &'a str, upper: &str, name: &str) -> Option<&'a str> {
    let open = format!("<{name}>");
    let at = upper.find(&open)? + open.len();
    let rest = &block[at..];
    let end = rest.find(['<', '\r', '\n']).unwrap_or(rest.len());
    Some(rest[..end].trim()).filter(|v| !v.is_empty())
}

fn ofx_date(raw: &str) -> Option<String> {
    let d = raw.get(..8).filter(|d| d.chars().all(|c| c.is_ascii_digit()))?;
    Some(format!("{}-{}-{}", &d[..4], &d[4..6], &d[6..]))
}

pub fn ofx_totals(text: &str, categories: &[Category]) -> Option<Value> {
    let upper = text.to_ascii_uppercase();
    let mut inflow = 0.0;
    let mut outflow = 0.0;
    let mut count = 0usize;
    let mut dates: Vec<String> = vec![];
    let mut ledger = Ledger::default();
    let mut at = 0;
    while let Some(start) = upper[at..].find("<STMTTRN>").map(|i| at + i + "<STMTTRN>".len()) {
        let end = upper[start..].find("</STMTTRN>").or_else(|| upper[start..].find("<STMTTRN>")).map_or(upper.len(), |i| start + i);
        let (block, block_upper) = (&text[start..end], &upper[start..end]);
        if let Some(amount) = tag(block, block_upper, "TRNAMT").and_then(number) {
            count += 1;
            if amount >= 0.0 {
                inflow += amount;
            } else {
                outflow += amount;
            }
            let date = tag(block, block_upper, "DTPOSTED").and_then(ofx_date);
            if let Some(description) = tag(block, block_upper, "MEMO").or_else(|| tag(block, block_upper, "NAME")) {
                ledger.add(description, amount, date.as_ref().map(|d| d[..7].to_owned()));
            }
            dates.extend(date);
        }
        at = end;
    }
    if count == 0 {
        return None;
    }
    dates.sort();
    let mut out = json!({
        "extrato": {
            "lancamentos": count,
            "entradas": round2(inflow),
            "saidas": round2(outflow),
            "saldo_do_periodo": round2(inflow + outflow),
            "primeira_data": dates.first(),
            "ultima_data": dates.last(),
        }
    });
    if let Some(grouped) = ledger.to_json(categories) {
        out["por_descricao"] = grouped;
    }
    if let Some(ledger) = upper.find("<LEDGERBAL>") {
        let (block, block_upper) = (&text[ledger..], &upper[ledger..]);
        if let Some(balance) = tag(block, block_upper, "BALAMT").and_then(number) {
            out["extrato"]["saldo_final_informado_pelo_banco"] = json!(round2(balance));
            out["extrato"]["data_do_saldo"] = json!(tag(block, block_upper, "DTASOF").and_then(ofx_date));
        }
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_numbers() {
        assert_eq!(number("R$ 1.234,56"), Some(1234.56));
        assert_eq!(number("-5,00"), Some(-5.0));
        assert_eq!(number("R$ -5,00"), Some(-5.0));
        assert_eq!(number("-R$ 5,00"), Some(-5.0));
        assert_eq!(number("1,234.56"), Some(1234.56));
        assert_eq!(number("(12,00)"), Some(-12.0));
        assert_eq!(number("150,00 D"), Some(-150.0));
        assert_eq!(number("150,00 C"), Some(150.0));
        assert_eq!(number("89.9"), Some(89.9));
        assert_eq!(number("1.234.567"), Some(1_234_567.0));
        assert_eq!(number("1.2E-3"), Some(0.0012));
        assert_eq!(number("42"), Some(42.0));
        for text in ["", "01/12/2026", "10:30", "Pão", "12%", "R$", "(11) 9999-9999", "1.2.3,4.5", "Total"] {
            assert_eq!(number(text), None, "{text}");
        }
    }

    #[test]
    fn sums_every_row_of_a_bank_csv() {
        let mut csv = String::from("Extrato de conta corrente\nData;Descrição;Valor\n");
        for i in 0..1000 {
            csv.push_str(&format!("01/12/2026;Compra {i};-10,50\n"));
        }
        csv.push_str("02/12/2026;Salário;\"5.000,00\"\nSaldo do dia;;-5.500,00\n");
        let t = csv_totals(&csv, &[]).unwrap();
        assert_eq!(t["linhas_somadas"], 1001);
        assert_eq!(t["colunas"][0]["coluna"], "Valor");
        assert_eq!(t["colunas"][0]["soma"], -5500.0);
        assert_eq!(t["colunas"][0]["minimo"], -10.5);
        assert_eq!(t["colunas"][0]["maximo"], 5000.0);
        assert_eq!(t["extrato"]["entradas"], 5000.0);
        assert_eq!(t["extrato"]["saidas"], -10500.0);
        assert_eq!(t["extrato"]["saldo"], -5500.0);
        assert_eq!(t["linhas_de_total_ou_saldo_ignoradas"], 1);
    }

    #[test]
    fn groups_by_description_recurring_and_categories() {
        let mut csv = String::from("Data;Descrição;Valor\n");
        for month in 1..=3 {
            csv.push_str(&format!("05/{month:02}/2026;NETFLIX.COM {month:02}/03;-39,90\n"));
            csv.push_str(&format!("10/{month:02}/2026;Carrefour Loja {month};-{},00\n", 100 * month));
        }
        csv.push_str("12/03/2026;Uber *Trip;-25,00\n15/03/2026;Salário;5000,00\n");
        let categories =
            categories(&json!({ "categorias": { "Assinaturas": ["netflix"], "Mercado": ["CARREFOUR"], "Transporte": ["uber", "99"], "Vazia": [] } }));
        assert_eq!(categories.len(), 3);
        let t = csv_totals(&csv, &categories).unwrap();
        let g = &t["por_descricao"];
        assert_eq!(g["maiores_por_descricao"][0]["descricao"], "Salário");
        assert_eq!(g["recorrentes"]["itens"], json!([{ "descricao": "NETFLIX.COM 01/03", "valor_medio": -39.9, "meses": ["2026-01", "2026-02", "2026-03"] }]));
        assert_eq!(g["recorrentes"]["total_por_ano"], 478.8);
        assert_eq!(
            g["por_categoria"],
            json!([
                { "categoria": "Mercado", "soma": -600.0, "lancamentos": 3 },
                { "categoria": "Assinaturas", "soma": -119.7, "lancamentos": 3 },
                { "categoria": "Transporte", "soma": -25.0, "lancamentos": 1 }
            ])
        );
        assert_eq!(g["sem_categoria"]["lancamentos"], 1);
    }

    #[test]
    fn reads_months() {
        assert_eq!(month_of("05/12/2026").as_deref(), Some("2026-12"));
        assert_eq!(month_of("2026-12-05 10:30").as_deref(), Some("2026-12"));
        assert_eq!(month_of("05/12/26").as_deref(), Some("2026-12"));
        assert_eq!(month_of("46000").as_deref(), Some("2025-12"));
        assert_eq!(month_of("05/12").as_deref(), Some("--12"));
        assert_eq!(month_of("Pix"), None);
        assert_eq!(key("COMPRA CARTÃO 05/12 NETFLIX.COM"), "compra cartao netflix com");
    }

    #[test]
    fn credit_and_debit_columns_and_ignored_ones() {
        let csv = "Data,Histórico,Crédito,Débito,CPF\n01/12,Pix,100.00,,12345678900\n02/12,Luz,,80.00,12345678900\n";
        let t = csv_totals(csv, &[]).unwrap();
        assert_eq!(t["extrato"]["entradas"], 100.0);
        assert_eq!(t["extrato"]["saidas"], -80.0);
        assert_eq!(t["extrato"]["saldo"], 20.0);
        assert_eq!(t["colunas_nao_somadas"], json!(["CPF"]));
        assert!(csv_totals("nome;cidade\nAna;Recife\n", &[]).is_none());
        assert_eq!(letters(0), "A");
        assert_eq!(letters(27), "AB");
    }

    #[test]
    fn sums_an_ofx_statement() {
        let ofx = "OFXHEADER:100\n<OFX><BANKTRANLIST>\n<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201120000[-3:BRT]<TRNAMT>-50.00<MEMO>Mercado</STMTTRN>\n\
                   <STMTTRN>\n<TRNTYPE>CREDIT\n<DTPOSTED>20261205\n<TRNAMT>1200,00\n<MEMO>Salário\n</STMTTRN>\n\
                   <stmttrn><trntype>DEBIT<dtposted>20261203<trnamt>-25.5</stmttrn></BANKTRANLIST>\n\
                   <LEDGERBAL><BALAMT>1124.50<DTASOF>20261205</LEDGERBAL></OFX>";
        let t = ofx_totals(ofx, &[]).unwrap();
        assert_eq!(t["extrato"]["lancamentos"], 3);
        assert_eq!(t["extrato"]["entradas"], 1200.0);
        assert_eq!(t["extrato"]["saidas"], -75.5);
        assert_eq!(t["extrato"]["saldo_do_periodo"], 1124.5);
        assert_eq!(t["extrato"]["primeira_data"], "2026-12-01");
        assert_eq!(t["extrato"]["ultima_data"], "2026-12-05");
        assert_eq!(t["extrato"]["saldo_final_informado_pelo_banco"], 1124.5);
        assert!(ofx_totals("sem lançamentos", &[]).is_none());
    }
}
