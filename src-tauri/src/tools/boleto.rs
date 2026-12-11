//! Febraban: banco tem 47 números; arrecadação (consumo e tributo), 48 começando com 8.

use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{Value, json};

use super::{arg_str, civil_from_days, days_from_civil, totals};

const BANKS: &[(&str, &str)] = &[
    ("001", "Banco do Brasil"),
    ("004", "Banco do Nordeste"),
    ("033", "Santander"),
    ("041", "Banrisul"),
    ("070", "BRB"),
    ("077", "Inter"),
    ("104", "Caixa"),
    ("136", "Unicred"),
    ("208", "BTG Pactual"),
    ("212", "Banco Original"),
    ("237", "Bradesco"),
    ("260", "Nubank"),
    ("290", "PagBank"),
    ("323", "Mercado Pago"),
    ("336", "C6 Bank"),
    ("341", "Itaú"),
    ("380", "PicPay"),
    ("422", "Safra"),
    ("748", "Sicredi"),
    ("756", "Sicoob"),
];

pub fn check(args: &Value) -> Result<Value, String> {
    let digits: String = arg_str(args, "linha")?.chars().filter(char::is_ascii_digit).collect();
    let today = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64 / 86_400).unwrap_or(0);
    let mut out = match digits.len() {
        47 => bank(&digits, today),
        48 if digits.starts_with('8') => utility(&digits),
        n => {
            return Err(tr!(
                format!("The typeable line has {n} digits. A bank slip has 47; a utility bill or tax, 48 starting with 8. Type it again from the slip."),
                format!(
                    "A linha digitável tem {n} números. Boleto de banco tem 47; conta de consumo ou tributo, 48 começando com 8. Digite de novo a partir do boleto."
                ),
                format!(
                    "La línea digitable tiene {n} números. Un boleto bancario tiene 47; una factura de servicios o un impuesto, 48 empezando por 8. Escríbela de nuevo desde el boleto."
                ),
                format!(
                    "La ligne numérique compte {n} chiffres. Un boleto bancaire en a 47 ; une facture de service ou un impôt, 48 en commençant par 8. Retapez-la à partir du boleto."
                ),
                format!("这行可输入号码有 {n} 位。银行 boleto 有 47 位；水电账单或税费有 48 位，以 8 开头。请照着 boleto 重新输入。"),
                format!(
                    "入力用の番号は {n} 桁です。銀行の boleto は 47 桁、公共料金や税金は 8 で始まる 48 桁です。boleto を見ながらもう一度入力してください。"
                )
            ));
        }
    };
    out["confere_com_o_boleto"] = printed(args, &out);
    Ok(out)
}

fn mod10(digits: &str) -> u8 {
    let sum: u32 = digits
        .bytes()
        .rev()
        .enumerate()
        .map(|(i, b)| {
            let n = u32::from(b - b'0') * if i % 2 == 0 { 2 } else { 1 };
            n / 10 + n % 10
        })
        .sum();
    ((10 - sum % 10) % 10) as u8
}

fn mod11_sum(digits: &str) -> u32 {
    digits.bytes().rev().enumerate().map(|(i, b)| u32::from(b - b'0') * (2 + (i % 8) as u32)).sum()
}

fn bank_dv(digits: &str) -> u8 {
    match 11 - mod11_sum(digits) % 11 {
        0 | 10 | 11 => 1,
        dv => dv as u8,
    }
}

fn utility_mod11(digits: &str) -> u8 {
    match mod11_sum(digits) % 11 {
        0 | 1 => 0,
        r => (11 - r) as u8,
    }
}

fn digit(text: &str, at: usize) -> u8 {
    text.as_bytes()[at] - b'0'
}

fn cents(digits: &str) -> f64 {
    digits.parse::<u64>().unwrap_or(0) as f64 / 100.0
}

fn iso(days: i64) -> String {
    let (y, m, d) = civil_from_days(days);
    format!("{y:04}-{m:02}-{d:02}")
}

/// O fator voltou a 1000 em 22/02/2025: vale a leitura mais perto de hoje. 0 é sem vencimento.
fn due_date(factor: u32, today: i64) -> Option<String> {
    if factor == 0 {
        return None;
    }
    let old = days_from_civil(1997, 10, 7) + i64::from(factor);
    let new = days_from_civil(2025, 2, 22) - 1000 + i64::from(factor);
    Some(iso(if (new - today).abs() < (old - today).abs() { new } else { old }))
}

fn bank(line: &str, today: i64) -> Value {
    let fields = [(&line[0..9], 9), (&line[10..20], 20), (&line[21..31], 31)];
    let mut wrong: Vec<String> = fields
        .iter()
        .enumerate()
        .filter(|(_, (body, at))| mod10(body) != digit(line, *at))
        .map(|(i, _)| {
            tr!(
                format!("field {}", i + 1),
                format!("campo {}", i + 1),
                format!("campo {}", i + 1),
                format!("champ {}", i + 1),
                format!("字段 {}", i + 1),
                format!("フィールド {}", i + 1)
            )
        })
        .collect();
    let barcode = format!("{}{}{}{}{}{}", &line[0..4], &line[32..33], &line[33..47], &line[4..9], &line[10..20], &line[21..31]);
    if bank_dv(&format!("{}{}", &barcode[0..4], &barcode[5..])) != digit(&barcode, 4) {
        wrong.push(tr!("general check digit", "dígito geral", "dígito general", "chiffre de contrôle général", "总校验位", "全体のチェック ディジット").into());
    }
    let code = &line[0..3];
    let value = cents(&line[37..47]);
    let factor: u32 = line[33..37].parse().unwrap_or(0);
    json!({
        "tipo": tr!("bank slip", "boleto de banco", "boleto bancario", "boleto bancaire", "银行 boleto", "銀行の boleto"),
        "digitos_conferem": wrong.is_empty(),
        "digitos_que_nao_conferem": wrong,
        "banco": { "codigo": code, "nome": BANKS.iter().find(|(c, _)| *c == code).map(|(_, n)| n) },
        "moeda": if digit(line, 3) == 9 { tr!("real", "real", "real", "real", "雷亚尔", "レアル") } else { tr!("other", "outra", "otra", "autre", "其他", "その他") },
        "valor": (value > 0.0).then_some(value),
        "vencimento": due_date(factor, today),
        "codigo_de_barras": barcode,
        "observacao": observation(),
    })
}

/// O valor só é dinheiro quando o terceiro número é 6 ou 8; o vencimento não tem lugar fixo.
fn utility(line: &str) -> Value {
    let blocks: Vec<&str> = (0..4).map(|i| &line[i * 12..i * 12 + 11]).collect();
    let barcode = blocks.concat();
    let kind = digit(&barcode, 2);
    let dv = |text: &str| if matches!(kind, 6 | 7) { mod10(text) } else { utility_mod11(text) };
    let mut wrong: Vec<String> = blocks
        .iter()
        .enumerate()
        .filter(|(i, block)| dv(block) != digit(line, i * 12 + 11))
        .map(|(i, _)| {
            tr!(
                format!("block {}", i + 1),
                format!("bloco {}", i + 1),
                format!("bloque {}", i + 1),
                format!("bloc {}", i + 1),
                format!("第 {} 段", i + 1),
                format!("ブロック {}", i + 1)
            )
        })
        .collect();
    if !matches!(kind, 6..=9) {
        wrong.push(
            tr!(
                "value type (3rd digit)",
                "tipo de valor (3º número)",
                "tipo de valor (3.er número)",
                "type de valeur (3e chiffre)",
                "金额类型（第 3 位）",
                "金額の種類（3 桁目）"
            )
            .into(),
        );
    } else if dv(&format!("{}{}", &barcode[0..3], &barcode[4..])) != digit(&barcode, 3) {
        wrong.push(tr!("general check digit", "dígito geral", "dígito general", "chiffre de contrôle général", "总校验位", "全体のチェック ディジット").into());
    }
    let segment = match digit(&barcode, 1) {
        1 => tr!("city hall", "prefeitura", "municipalidad", "mairie", "市政府", "市役所"),
        2 => tr!("water and sewage", "água e esgoto", "agua y alcantarillado", "eau et assainissement", "供水和排水", "上下水道"),
        3 => tr!("electricity or gas", "energia elétrica ou gás", "electricidad o gas", "électricité ou gaz", "电力或燃气", "電気またはガス"),
        4 => tr!("telecom", "telecomunicações", "telecomunicaciones", "télécoms", "电信", "通信"),
        5 => tr!("government agency", "órgão do governo", "organismo del gobierno", "organisme public", "政府机构", "官公庁"),
        6 => tr!(
            "company identified by CNPJ (installments, carnês)",
            "empresa identificada pelo CNPJ (carnês e parecidos)",
            "empresa identificada por CNPJ (carnés y similares)",
            "entreprise identifiée par son CNPJ (paiements échelonnés, carnês)",
            "以 CNPJ 识别的公司（分期付款、carnês）",
            "CNPJ で識別される会社（分割払い、carnês）"
        ),
        7 => tr!("traffic fine", "multa de trânsito", "multa de tránsito", "amende de circulation", "交通罚款", "交通違反の罰金"),
        _ => tr!("bank's own use", "uso exclusivo do banco", "uso exclusivo del banco", "usage réservé à la banque", "银行内部专用", "銀行専用"),
    };
    let value = matches!(kind, 6 | 8).then(|| cents(&barcode[4..15])).filter(|v| *v > 0.0);
    json!({
        "tipo": tr!("utility bill or tax", "conta de consumo ou tributo", "factura de servicios o impuesto", "facture de service ou impôt", "水电账单或税费", "公共料金または税金"),
        "digitos_conferem": wrong.is_empty(),
        "digitos_que_nao_conferem": wrong,
        "segmento": segment,
        "valor": value,
        "codigo_de_barras": barcode,
        "observacao": observation(),
    })
}

fn observation() -> &'static str {
    tr!(
        "Calculated by OpenDoo from the digits (Febraban rules). Digits that don't check out mean a typo or a tampered slip: type the line again before concluding. Correct digits don't prove who receives the money: check the payee's name and CNPJ in the bank app.",
        "Calculado pelo OpenDoo a partir dos números (regras da Febraban). Dígito que não confere é erro de digitação ou boleto adulterado: digite a linha de novo antes de concluir. Dígitos certos não provam quem recebe o dinheiro: confira o nome e o CNPJ do beneficiário no app do banco.",
        "Calculado por OpenDoo a partir de los números (reglas de Febraban). Un dígito que no coincide es un error al escribir o un boleto adulterado: escribe la línea de nuevo antes de concluir. Los dígitos correctos no prueban quién recibe el dinero: comprueba el nombre y el CNPJ del beneficiario en la app del banco.",
        "Calculé par OpenDoo à partir des chiffres (règles de la Febraban). Un chiffre qui ne correspond pas signifie une faute de frappe ou un boleto falsifié : retapez la ligne avant de conclure. Des chiffres corrects ne prouvent pas qui reçoit l'argent : vérifiez le nom et le CNPJ du bénéficiaire dans l'app de la banque.",
        "由 OpenDoo 根据号码计算（Febraban 规则）。校验位不符说明输错了，或者 boleto 被篡改过：下结论之前请重新输入这行号码。校验位正确并不能证明钱会到谁手里：请在银行 App 中核对收款人的名称和 CNPJ。",
        "番号をもとに OpenDoo が計算しました（Febraban の規則）。チェック ディジットが合わない場合は入力ミスか、改ざんされた boleto です。結論を出す前にもう一度入力してください。数字が正しくても、お金を受け取る相手が正しいとは限りません。銀行アプリで受取人の名前と CNPJ を確認してください。"
    )
}

fn printed_date(text: &str) -> Option<String> {
    let parts: Vec<u32> = text.split(['/', '-', '.']).map(|p| p.trim().parse().ok()).collect::<Option<_>>()?;
    let (y, m, d) = match parts.as_slice() {
        [y, m, d] if *y > 31 => (*y, *m, *d),
        [d, m, y] => (*y, *m, *d),
        _ => return None,
    };
    let days = days_from_civil(i64::from(y), m, d);
    (civil_from_days(days) == (i64::from(y), m, d)).then(|| iso(days))
}

fn printed(args: &Value, line: &Value) -> Value {
    let value = args["valor"].as_str().and_then(totals::number).or_else(|| args["valor"].as_f64());
    let due = args["vencimento"].as_str().and_then(printed_date);
    json!({
        "valor": value.map(|v| line["valor"].as_f64().is_some_and(|l| (l - v).abs() < 0.005)),
        "vencimento": due.map(|d| line["vencimento"].as_str() == Some(d.as_str())),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bank_line(code: &str, factor: &str, value: &str, free: &str) -> String {
        let body = format!("{code}9{factor}{value}{free}");
        let dv = bank_dv(&body);
        let f1 = format!("{code}9{}", &free[0..5]);
        let (f2, f3) = (&free[5..15], &free[15..25]);
        format!("{f1}{}{f2}{}{f3}{}{dv}{factor}{value}", mod10(&f1), mod10(f2), mod10(f3))
    }

    #[test]
    fn check_digits() {
        assert_eq!(mod10("001905009"), 5);
        assert_eq!(mod10("4014481606"), 9);
        assert_eq!((utility_mod11("1"), utility_mod11("5"), utility_mod11("0")), (9, 1, 0));
        assert_eq!(bank_dv("0019373700000001000500940144816060680935031"), 3);
    }

    #[test]
    fn reads_a_bank_slip() {
        let today = days_from_civil(2026, 12, 7);
        let line = bank_line("341", "2010", "0000012345", "1234567890123456789012345");
        let r = bank(&line, today);
        assert_eq!(r["digitos_conferem"], true, "{r}");
        assert_eq!(r["banco"]["nome"], "Itaú");
        assert_eq!(r["valor"], 123.45);
        assert_eq!(r["vencimento"], due_date(2010, today).unwrap());
        let mut typo = line.clone().into_bytes();
        typo[12] = if typo[12] == b'0' { b'1' } else { b'0' };
        assert_eq!(bank(&String::from_utf8(typo).unwrap(), today)["digitos_conferem"], false);
    }

    #[test]
    fn due_factor_wraps_in_2025() {
        let today = days_from_civil(2026, 12, 7);
        assert_eq!(due_date(1000, today).as_deref(), Some("2025-02-22"));
        assert_eq!(due_date(9999, days_from_civil(2025, 1, 1)).as_deref(), Some("2025-02-21"));
        assert_eq!(due_date(1000, days_from_civil(2000, 7, 1)).as_deref(), Some("2000-07-03"));
        assert_eq!(due_date(0, today), None);
    }

    #[test]
    fn reads_a_utility_bill() {
        let barcode = "83620000001234500000000000000000000000000000";
        let mut body: Vec<u8> = barcode.bytes().collect();
        body[3] = b'0' + mod10(&format!("{}{}", &barcode[0..3], &barcode[4..]));
        let barcode = String::from_utf8(body).unwrap();
        let line: String = (0..4).map(|i| format!("{}{}", &barcode[i * 11..i * 11 + 11], mod10(&barcode[i * 11..i * 11 + 11]))).collect();
        let r = utility(&line);
        assert_eq!(r["digitos_conferem"], true, "{r}");
        assert_eq!(r["valor"], 123.45);
        assert_eq!(
            r["segmento"],
            tr!("electricity or gas", "energia elétrica ou gás", "electricidad o gas", "électricité ou gaz", "电力或燃气", "電気またはガス")
        );
    }

    #[test]
    fn compares_what_is_printed() {
        let line = json!({ "valor": 123.45, "vencimento": "2026-12-20" });
        let r = printed(&json!({ "valor": "R$ 123,45", "vencimento": "20/12/2026" }), &line);
        assert_eq!(r, json!({ "valor": true, "vencimento": true }));
        let r = printed(&json!({ "valor": "1.234,50" }), &line);
        assert_eq!(r, json!({ "valor": false, "vencimento": null }));
        assert_eq!(printed_date("31/02/2026"), None);
    }
}
