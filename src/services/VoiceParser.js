import { GROQ_API_KEY, GROQ_API_URL } from './Service.js';
import { detectTemplate, getTemplateCode } from './TemplateEngine.js';

// ─── Local Rule-Based Fallback Parser ───────────────────────────────────────

const NOISE_WORDS = [
  'uh', 'um', 'please', 'can you', 'i want to', 'i want', 'could you',
  'would you', 'just', 'hey', 'okay', 'ok', 'so', 'now',
];

const ARITHMETIC_MAP = {
  'plus': '+',
  'add': '+',
  'minus': '-',
  'subtract': '-',
  'subtracted by': '-',
  'multiply': '*',
  'multiplied by': '*',
  'times': '*',
  'divide': '/',
  'divided by': '/',
  'modulo': '%',
  'mod': '%',
};

const COMPARE_MAP = {
  'greater than or equal to': '>=',
  'less than or equal to': '<=',
  'greater than or equal': '>=',
  'less than or equal': '<=',
  'not equal to': '!=',
  'not equal': '!=',
  'greater than': '>',
  'less than': '<',
  'equal to': '==',
  'equals': '==',
};

const ASSIGN_KEYWORDS = ['assign', 'store in', 'gets', 'be', 'is', 'equal'];

// ─── Utilities ────────────────────────────────────────────────────────────────

function filterNoise(text) {
  let cleaned = text.toLowerCase().trim();
  for (const noise of NOISE_WORDS) {
    const re = new RegExp(`\\b${noise}\\b`, 'gi');
    cleaned = cleaned.replace(re, '').replace(/\s+/g, ' ').trim();
  }
  return cleaned;
}

function toIdentifier(name) {
  return name.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
}

function replaceArithmetic(text) {
  let result = text;
  const multiWord = ['multiplied by', 'divided by', 'subtracted by'];
  for (const phrase of multiWord) {
    if (ARITHMETIC_MAP[phrase]) {
      result = result.replace(new RegExp(phrase, 'gi'), ARITHMETIC_MAP[phrase]);
    }
  }
  for (const [word, sym] of Object.entries(ARITHMETIC_MAP)) {
    if (multiWord.includes(word)) continue;
    result = result.replace(new RegExp(`\\b${word}\\b`, 'gi'), sym);
  }
  return result;
}

function replaceCompare(text) {
  let result = text;
  // Longest first to avoid partial replacements
  const sorted = Object.keys(COMPARE_MAP).sort((a, b) => b.length - a.length);
  for (const phrase of sorted) {
    result = result.replace(new RegExp(phrase, 'gi'), ` ${COMPARE_MAP[phrase]} `);
  }
  return result.replace(/\s+/g, ' ').trim();
}

// ─── Statement Parsers ────────────────────────────────────────────────────────

function parseInputStatement(text) {
  const inputPatterns = [
    /(?:take|get|read|store)?\s*input\s+(?:in|into|to|for|as|and store it in|and store in)?\s+([a-z_][a-z0-9_ ]*)/i,
    /(?:take|get|read)\s+(?:input|value)\s+(?:from user\s+)?(?:in|into|to|as)?\s+([a-z_][a-z0-9_ ]*)/i,
    /([a-z_][a-z0-9_ ]*)\s+(?:equals?|gets?|=)\s+input\s*\(\s*\)/i,
  ];
  for (const pat of inputPatterns) {
    const m = text.match(pat);
    if (m) return `${toIdentifier(m[1])} = input()`;
  }
  if (/(?:take|get|read)\s+(?:an?\s+)?input/i.test(text)) return `input()`;
  return null;
}

function parsePrintStatement(text) {
  // "print x" | "print the value of x" | "display x" | "output x" | "show x"
  const m = text.match(/(?:print|display|output|show)\s+(?:the\s+value\s+of\s+|the\s+)?([a-z_][a-z0-9_ ]*)/i);
  if (m) return `print(${toIdentifier(m[1])})`;
  return null;
}

function isComplex(expr) {
  return /[+\-]/.test(expr) && /[*/]/.test(expr);
}

function decomposeToTAC(lhs, rhs, tempStart) {
  const lines = [];
  let tempCount = tempStart;

  let processed = rhs;
  const mulDivRe = /(\w+)\s*([*/])\s*(\w+)/g;
  let match;
  const temps = [];

  while ((match = mulDivRe.exec(rhs)) !== null) {
    const tName = `t${tempCount++}`;
    lines.push(`${tName} = ${match[1]} ${match[2]} ${match[3]}`);
    temps.push({ orig: match[0], temp: tName });
  }

  for (const { orig, temp } of temps) {
    processed = processed.replace(orig, temp);
  }

  lines.push(`${lhs} = ${processed.trim()}`);
  return { lines, nextTemp: tempCount };
}

// ─── Block Parsers ────────────────────────────────────────────────────────────

/**
 * Detect "loop from X to Y [and BODY]" or "loop N times [and BODY]"
 * Returns { loopLines: string[], bodyConsumed: true } or null.
 */
function parseLoopBlock(segment, bodySegments) {
  // Pattern: loop from X to Y
  let m = segment.match(/loop\s+from\s+(\w+)\s+to\s+(\w+)/i);
  if (m) {
    const start = m[1];
    const end = m[2];
    const body = buildLoopBody(bodySegments);
    const lines = [
      `i = ${start}`,
      `while i <= ${end}:`,
      ...body.map(l => `    ${l}`),
      `    i = i + 1`,
    ];
    return lines;
  }

  // Pattern: loop N times
  m = segment.match(/loop\s+(\w+)\s+times?/i);
  if (m) {
    const count = m[1];
    const body = buildLoopBody(bodySegments);
    const lines = [
      `i = 1`,
      `while i <= ${count}:`,
      ...body.map(l => `    ${l}`),
      `    i = i + 1`,
    ];
    return lines;
  }

  return null;
}

/**
 * Build the body lines for a loop from the remaining body segments.
 */
function buildLoopBody(bodySegments) {
  if (!bodySegments || bodySegments.length === 0) return ['pass'];
  const body = [];
  for (const seg of bodySegments) {
    const trimmed = seg.trim();
    // print i / print x
    const printLine = parsePrintStatement(trimmed);
    if (printLine) { body.push(printLine); continue; }
    // input
    const inputLine = parseInputStatement(trimmed);
    if (inputLine) { body.push(inputLine); continue; }
    // arithmetic / assignment
    const arithLine = replaceArithmetic(trimmed);
    if (/[+\-*/]/.test(arithLine) && /[a-z]/i.test(arithLine)) {
      body.push(arithLine.replace(/\s*([+\-*/])\s*/g, ' $1 ').trim());
      continue;
    }
    if (trimmed.length > 0) body.push(`# ${trimmed}`);
  }
  return body.length > 0 ? body : ['pass'];
}

/**
 * Detect "if CONDITION then BODY [else ELSEBODY]"
 * Returns lines[] or null.
 */
function parseIfBlock(segment, bodySegments) {
  // "if X greater than Y" | "if X > Y"
  const ifMatch = segment.match(/^if\s+(.+)/i);
  if (!ifMatch) return null;

  let condition = ifMatch[1].trim();

  // Try to split "if COND then BODY"
  const thenIdx = condition.search(/\bthen\b/i);
  let thenBody = [];
  let elseBody = [];

  if (thenIdx !== -1) {
    const afterThen = condition.slice(thenIdx + 4).trim();
    condition = condition.slice(0, thenIdx).trim();

    // Split else
    const elseIdx = afterThen.search(/\belse\b/i);
    if (elseIdx !== -1) {
      thenBody = [afterThen.slice(0, elseIdx).trim()];
      elseBody = [afterThen.slice(elseIdx + 4).trim()];
    } else {
      thenBody = [afterThen];
    }
  } else {
    // Body comes from remaining bodySegments
    thenBody = bodySegments || [];
  }

  condition = replaceCompare(condition);
  condition = replaceArithmetic(condition);

  const thenLines = buildLoopBody(thenBody);
  const lines = [`if ${condition}:`, ...thenLines.map(l => `    ${l}`)];

  if (elseBody.length > 0) {
    const elseLines = buildLoopBody(elseBody);
    lines.push('else:');
    lines.push(...elseLines.map(l => `    ${l}`));
  }

  return lines;
}

// ─── Main Local Parser ────────────────────────────────────────────────────────

function localParse(rawText) {
  const cleaned = filterNoise(rawText);

  // Split on sequence keywords: then / and then / after that / finally / , / and
  const segments = cleaned
    .split(/(?:\bthen\b|\band then\b|\bafter that\b|\bfinally\b|,)/i)
    .map(s => s.trim())
    .filter(Boolean);

  const output = [];
  let tempCount = 1; // global across all steps

  let i = 0;
  while (i < segments.length) {
    const seg = segments[i];

    // ── 1. Loop block ──────────────────────────────────────────────────────────
    if (/\bloop\b/i.test(seg)) {
      // Collect body from following segments (up to next "structural" keyword)
      const bodySegs = [];
      let j = i + 1;
      while (j < segments.length && !/\bloop\b/i.test(segments[j]) && !/^if\b/i.test(segments[j])) {
        bodySegs.push(segments[j]);
        j++;
      }
      const loopLines = parseLoopBlock(seg, bodySegs);
      if (loopLines) {
        output.push(...loopLines);
        i = j; // skip consumed segments
        continue;
      }
    }

    // ── 2. If block ────────────────────────────────────────────────────────────
    if (/^if\b/i.test(seg)) {
      // Check if the condition has an inline "then"
      if (/\bthen\b/i.test(seg)) {
        const ifLines = parseIfBlock(seg, []);
        if (ifLines) { output.push(...ifLines); i++; continue; }
      } else {
        // Collect body from next segment
        const bodySegs = i + 1 < segments.length ? [segments[i + 1]] : [];
        const elseIdx = segments.findIndex((s, idx) => idx > i + 1 && /^else\b/i.test(s));
        const ifLines = parseIfBlock(seg, bodySegs);
        if (ifLines) {
          output.push(...ifLines);
          i += 1 + bodySegs.length;
          continue;
        }
      }
    }

    // ── 3. Print statement ─────────────────────────────────────────────────────
    const printLine = parsePrintStatement(seg);
    if (printLine) { output.push(printLine); i++; continue; }

    // ── 4. Input statement ─────────────────────────────────────────────────────
    const inputLine = parseInputStatement(seg);
    if (inputLine) { output.push(inputLine); i++; continue; }

    // ── 5. Assignment: "x equals y plus 10" ───────────────────────────────────
    let assigned = false;
    for (const kw of ASSIGN_KEYWORDS) {
      const re = new RegExp(`^([a-z_][a-z0-9_ ]*)\\s+${kw}\\s+(.+)$`, 'i');
      const m = seg.match(re);
      if (m) {
        const lhs = toIdentifier(m[1]);
        let rhs = replaceArithmetic(m[2].trim());
        rhs = rhs.replace(/\s*([+\-*/])\s*/g, ' $1 ').trim();

        if (isComplex(rhs)) {
          const { lines, nextTemp } = decomposeToTAC(lhs, rhs, tempCount);
          tempCount = nextTemp;
          output.push(...lines);
        } else {
          output.push(`${lhs} = ${rhs}`);
        }
        assigned = true;
        break;
      }
    }
    if (assigned) { i++; continue; }

    // ── 6. "add/sum X and Y store in Z" ───────────────────────────────────────
    {
      const addStoreMatch = seg.match(
        /(?:add|sum)\s+([a-z_]\w*)\s+(?:and|plus|\+)\s+([a-z_]\w*)\s+(?:store in|store|into|in|and store in)\s+([a-z_]\w*)/i
      );
      if (addStoreMatch) {
        const [, a, b, dest] = addStoreMatch;
        const tName = `t${tempCount++}`;
        output.push(`${tName} = ${a} + ${b}`);
        output.push(`${dest} = ${tName}`);
        i++; continue;
      }
    }

    // ── 7. Plain arithmetic expression (no explicit assignment) ────────────────
    const arithLine = replaceArithmetic(seg);
    if (/[+\-*/]/.test(arithLine) && /[a-z]/i.test(arithLine)) {
      output.push(arithLine.replace(/\s*([+\-*/])\s*/g, ' $1 ').trim());
      i++; continue;
    }

    // ── 8. Fallback ────────────────────────────────────────────────────────────
    if (seg.length > 0) output.push(`# ${seg}`);
    i++;
  }

  return output.join('\n');
}

// ─── Groq System Prompt ───────────────────────────────────────────────────────

const VOICE_SYSTEM_PROMPT = `You are a Voice-to-Code Engine.

Your job is to:
1. Take speech-transcribed text
2. Convert it into valid, minimal, clean Python-like code
3. Ensure it is compatible with a compiler pipeline (lexical → syntax → semantic → IR → optimization → assembly)
4. Output ONLY code (no explanation, no markdown, no comments unless explicitly spoken)

Rules:
- Variable names: convert spoken words to valid identifiers ("total sum" → "total_sum")
- Input: "take input / get input / read input" → input(); if variable: x = input()
- Print: "print x" / "display x" / "output x" → print(x)
- Arithmetic: plus→+  minus→-  multiply/times→*  divide→/  modulo→%
- Compare: greater than→>  less than→<  equal to→==  not equal to→!=  greater than or equal to→>=
- Assignment: equals/assign/store in/gets/is → =
- Sequence keywords: "then" / "and then" / "after that" / "finally" → next statement/line
- Preserve operator precedence; break mixed-precedence into TAC:
    "total equals price plus rate times 60" →
    t1 = rate * 60
    t2 = price + t1
    total = t2
- Loops: "loop from X to Y" or "loop N times" → while loop with counter i
    "take input n then loop from 1 to n and print i" →
    n = input()
    i = 1
    while i <= n:
        print(i)
        i = i + 1
- If/else: "if X greater than Y then Z else W" →
    if x > y:
        z
    else:
        w
- Ignore noise: uh, um, please, can you, I want to, could you, just, hey
- Multi-step: each "then/after that/finally" clause = new statement
- DO NOT generate classes, functions, or imports unless explicitly spoken

Output ONLY code lines. No markdown fences. No explanations.`;

// ─── Main Export ──────────────────────────────────────────────────────────────

export async function convertVoiceToCode(transcript) {
  if (!transcript || !transcript.trim()) return '';

  // ── Step 1: Template detection (instant, no API) ───────────────────────────
  const templateKey = detectTemplate(transcript);
  if (templateKey) {
    return getTemplateCode(templateKey);
  }

  // ── Step 2: Groq LLM ───────────────────────────────────────────────────────
  if (GROQ_API_KEY && GROQ_API_KEY !== 'undefined') {
    try {
      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [
            { role: 'system', content: VOICE_SYSTEM_PROMPT },
            { role: 'user', content: transcript.trim() },
          ],
          temperature: 0.05,
          max_tokens: 512,
        }),
      });

      if (!response.ok) throw new Error(`Groq error: ${response.status}`);

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content?.trim();

      if (content) {
        return content
          .replace(/^```[\w]*\n?/gm, '')
          .replace(/^```$/gm, '')
          .trim();
      }
    } catch (err) {
      console.warn('Voice Groq failed, using local parser:', err);
    }
  }

  // ── Step 3: Local rule-based fallback ─────────────────────────────────────
  return localParse(transcript);
}
