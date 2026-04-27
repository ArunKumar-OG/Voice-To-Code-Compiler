# Voice-to-Code Compiler Engine — Implementation Plan

## Goal
Upgrade the Voice-to-Code frontend engine with two major features:
1. **Enhanced Multi-Step Parser** — sequence keywords (`then`, `and`, `after that`, `finally`), loop/conditional block detection, structured Python-style output, TAC temp variables
2. **Predefined Code Template Engine** — bypass the LLM entirely when a known algorithm is detected, returning full canonical implementations instantly

---

## Proposed Changes

### Feature 1 — Enhanced VoiceParser

#### [MODIFY] [VoiceParser.js](file:///c:/Users/Arun%20Kumar/Desktop/compiler-design-main/src/services/VoiceParser.js)

- Expand sequence-keyword splitter to also handle: `and`, `after that`, `finally`
- Add **block detection** for these spoken patterns:
  - `loop from X to Y` / `loop X times` → `while` loop with counter
  - `if … then … else …` → `if/else` block
  - `for … print …` / `for … do …` → `for` / `while` block
- Add **loop body parsing** (generate `print(i)`, arithmetic ops etc. inside indented blocks)
- Add `print` statement detection: `"print X"` → `print(x)`
- Improve TAC temp variable numbering to be global across all steps (not reset per line)
- Improve `VOICE_SYSTEM_PROMPT` sent to Groq with new rules (blocks, print, sequence words)

---

### Feature 2 — Template Engine (New File)

#### [NEW] [TemplateEngine.js](file:///c:/Users/Arun%20Kumar/Desktop/compiler-design-main/src/services/TemplateEngine.js)

- Export `detectTemplate(text)` — returns matched template name or `null`
- Export `getTemplateCode(name)` — returns the full pre-written code string
- Supported templates (all Python):
  | Speech Trigger | Template |
  |---|---|
  | binary search | `binary_search(arr, target)` with while loop |
  | linear search | `linear_search(arr, target)` |
  | bubble sort | `bubble_sort(arr)` |
  | merge sort | `merge_sort(arr)` (divide & conquer) |
  | insertion sort | `insertion_sort(arr)` |
  | selection sort | `selection_sort(arr)` |
  | factorial | recursive `factorial(n)` |
  | fibonacci | iterative `fibonacci(n)` |
  | prime number / check prime | `is_prime(n)` |
  | palindrome | `is_palindrome(s)` |
  | reverse string | `reverse_string(s)` |
  | linked list | basic `Node` + `LinkedList` class |
  | stack | `Stack` class with push/pop |
  | queue | `Queue` class with enqueue/dequeue |

#### [MODIFY] [VoiceParser.js](file:///c:/Users/Arun%20Kumar/Desktop/compiler-design-main/src/services/VoiceParser.js)

- Import `detectTemplate` / `getTemplateCode` from `TemplateEngine.js`
- In `convertVoiceToCode()`: **check for template FIRST** before Groq and local parser
  - If template found → return template code immediately (no API call)

---

### Feature 3 — UI Tips Update

#### [MODIFY] [VoiceInput.jsx](file:///c:/Users/Arun%20Kumar/Desktop/compiler-design-main/src/components/VoiceInput.jsx)

- Update the idle-state usage tips to showcase new capabilities:
  - Template example: `"write binary search"` → full algorithm
  - Loop example: `"take input n then loop from 1 to n and print i"`
  - If example: `"if x greater than 0 then print x"`
  - Multi-step: `"take input x then take input y then add them store in z"`

---

## Verification Plan

### Automated
- Run `npm run dev` and confirm the app starts without errors

### Manual Browser Tests
1. Say `"write code for binary search"` → should return full `binary_search` function without LLM call
2. Say `"take input n then loop from 1 to n and print i"` → should return:
   ```python
   n = input()
   i = 1
   while i <= n:
       print(i)
       i = i + 1
   ```
3. Say `"take input in x then take input in y then add them and store in z"` → multi-line TAC output
4. Say `"write factorial"` → full recursive function
5. Insert generated code into editor → verify it appears in textarea
