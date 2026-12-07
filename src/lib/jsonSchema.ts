/**
 * Esquemas JSON das ferramentas de MCPs de fora (npm e comunidade): o que o modelo recebe e o que ele manda de volta.
 * Os embutidos do OpenDoo fazem o mesmo no Rust (opendoo_mcp.rs).
 */

type Schema = Record<string, unknown>;

const isRecord = (value: unknown): value is Schema => typeof value === "object" && value !== null && !Array.isArray(value);

// ---------- Argumentos no tipo do esquema ----------

const NUMBER_TEXT = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/**
 * Modelos pequenos mandam `"5"`, `"false"` ou `"[...]"` onde o esquema pede número, booleano ou lista. Um texto vira
 * o tipo pedido só quando a propriedade não aceita texto e ele é exatamente daquele tipo; o resto passa como veio.
 */
export function coerceArgs(args: Record<string, unknown>, schema: unknown): Record<string, unknown> {
  if (!isRecord(schema)) return args;
  const typed = typedValue(args, schema);
  return isRecord(typed) ? typed : args;
}

function typedValue(value: unknown, schema: Schema): unknown {
  const typed = typeof value === "string" ? typedText(value, acceptedTypes(schema)) : value;
  if (Array.isArray(typed)) {
    const items = itemsSchema(schema);
    return items ? typed.map(item => typedValue(item, items)) : typed;
  }
  if (!isRecord(typed)) return typed;
  return Object.fromEntries(
    Object.entries(typed).map(([key, item]) => {
      const property = propertySchema(schema, key);
      return [key, property ? typedValue(item, property) : item];
    }),
  );
}

const unionOf = (schema: Schema): unknown[] => [schema.anyOf, schema.oneOf].flatMap(list => (Array.isArray(list) ? list : []));

const branches = (schema: Schema): Schema[] => [schema, ...unionOf(schema).filter(isRecord).flatMap(branches)];

function subschema(schema: Schema, part: (branch: Schema) => unknown[]): Schema | undefined {
  const found = branches(schema).flatMap(part);
  if (!found.length) return undefined;
  return found.length === 1 && isRecord(found[0]) ? found[0] : { anyOf: found };
}

const itemsSchema = (schema: Schema) => subschema(schema, branch => (isRecord(branch.items) ? [branch.items] : []));

const propertySchema = (schema: Schema, key: string) =>
  subschema(schema, branch => {
    if (isRecord(branch.properties) && Object.hasOwn(branch.properties, key)) return [branch.properties[key]];
    if (isRecord(branch.additionalProperties)) return [branch.additionalProperties];
    return [];
  });

/** Os tipos que a propriedade aceita; `null` quando o esquema não diz (aí nada é convertido). */
function acceptedTypes(schema: Schema): Set<string> | null {
  const union = unionOf(schema);
  if (schema.type === undefined && !union.length) return null;
  const types = new Set([schema.type].flat().filter((type): type is string => typeof type === "string"));
  for (const branch of union) {
    const more = isRecord(branch) ? acceptedTypes(branch) : null;
    if (!more) return null;
    for (const type of more) types.add(type);
  }
  return types;
}

function typedText(text: string, types: Set<string> | null): unknown {
  if (!types || types.has("string")) return text;
  const trimmed = text.trim();
  if ((types.has("number") || types.has("integer")) && NUMBER_TEXT.test(trimmed)) {
    const number = Number(trimmed);
    if (Number.isInteger(number) ? Number.isSafeInteger(number) : Number.isFinite(number) && types.has("number")) return number;
  }
  if (types.has("boolean") && (trimmed === "true" || trimmed === "false")) return trimmed === "true";
  if (types.has("null") && trimmed === "null") return null;
  if ((types.has("array") && trimmed.startsWith("[")) || (types.has("object") && trimmed.startsWith("{"))) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed) ? types.has("array") : isRecord(parsed) && types.has("object")) return parsed;
    } catch {
      /* não era JSON: fica o texto */
    }
  }
  return text;
}

// ---------- Esquema que o modelo recebe ----------

const DATA_KEYS = new Set(["const", "default", "enum", "examples"]);
const SCHEMA_MAPS = new Set(["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"]);
const MAX_DEPTH = 64;

function pointerTarget(root: unknown, ref: string): Schema | undefined {
  if (ref !== "#" && !ref.startsWith("#/")) return undefined;
  let node = root;
  for (const raw of ref === "#" ? [] : ref.slice(2).split("/")) {
    let token = raw;
    try {
      token = decodeURIComponent(raw);
    } catch {
      /* fica como veio */
    }
    token = token.replaceAll("~1", "/").replaceAll("~0", "~");
    if (Array.isArray(node) && /^(?:0|[1-9]\d*)$/.test(token)) node = node[Number(token)];
    else if (isRecord(node) && Object.hasOwn(node, token)) node = node[token];
    else return undefined;
  }
  return isRecord(node) ? node : undefined;
}

/** O esquema se refere a si mesmo (um `$ref` que volta para quem o contém): não dá para expandir nem mandar ao modelo. */
export function hasSchemaLoop(schema: unknown): boolean {
  const open = new Set<string>();
  const checked = new Set<string>();
  const loops = (node: unknown, depth: number): boolean => {
    if (depth > MAX_DEPTH) return true;
    if (Array.isArray(node)) return node.some(item => loops(item, depth + 1));
    if (!isRecord(node)) return false;
    if (typeof node.$recursiveRef === "string" || typeof node.$dynamicRef === "string") return true;
    const ref = node.$ref;
    if (typeof ref === "string" && !checked.has(ref)) {
      if (open.has(ref)) return true;
      const target = pointerTarget(schema, ref);
      if (target) {
        open.add(ref);
        const found = loops(target, depth + 1);
        open.delete(ref);
        if (found) return true;
        checked.add(ref);
      }
    }
    return Object.entries(node).some(([key, value]) => {
      if (key === "$ref" || DATA_KEYS.has(key)) return false;
      if (SCHEMA_MAPS.has(key) && isRecord(value)) return Object.values(value).some(child => loops(child, depth + 1));
      return loops(value, depth + 1);
    });
  };
  return loops(schema, 0);
}

/**
 * O esquema de um MCP de fora no formato que os modelos aceitam: `$ref` locais expandidos (e `$defs`/`definitions`
 * fora), `anyOf` aninhados achatados, ramos repetidos tirados e um `anyOf` de um ramo só juntado ao resto. Quem tem
 * `$ref` recursivo não passa por aqui: confira antes com `hasSchemaLoop`.
 */
export function normalizeSchema(schema: Schema): Schema {
  const out = normalize(schema, schema, 0);
  return isRecord(out) ? out : schema;
}

function normalize(node: unknown, root: Schema, depth: number): unknown {
  if (depth > MAX_DEPTH || !node || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(item => normalize(item, root, depth + 1));
  let source: Schema = node as Schema;
  if (typeof source.$ref === "string") {
    const target = pointerTarget(root, source.$ref);
    if (target) {
      const { $ref: _ref, ...rest } = source;
      source = { ...target, ...rest };
    }
  }
  let result: Schema = {};
  for (const [key, value] of Object.entries(source)) {
    if (key === "$schema" || key === "$defs" || key === "definitions") continue;
    if (DATA_KEYS.has(key)) result[key] = value;
    else if (SCHEMA_MAPS.has(key) && isRecord(value)) result[key] = Object.fromEntries(Object.entries(value).map(([name, child]) => [name, normalize(child, root, depth + 1)]));
    else result[key] = normalize(value, root, depth + 1);
  }
  if (Array.isArray(result.anyOf)) {
    const flat = result.anyOf.flatMap(branch => (isRecord(branch) && Array.isArray(branch.anyOf) && Object.keys(branch).length === 1 ? branch.anyOf : [branch]));
    const seen = new Set<string>();
    const unique = flat.filter(branch => {
      const text = JSON.stringify(branch);
      if (seen.has(text)) return false;
      seen.add(text);
      return true;
    });
    if (unique.length === 1 && isRecord(unique[0])) {
      const { anyOf: _anyOf, ...rest } = result;
      result = { ...unique[0], ...rest };
    } else {
      result.anyOf = unique;
    }
  }
  return result;
}
