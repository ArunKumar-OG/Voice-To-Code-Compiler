# Voice-to-Code Integration Plan

## Overview

The existing Compiler Visualizer is a React + Vite app that takes **typed code** and runs it through a full compiler pipeline (lexical → syntax → semantic → IR → optimization → assembly), using Groq's LLaMA API for analysis with a local fallback parser.

The goal is to **replace the text-typing experience** with a **Voice-to-Code engine**:  
1. User clicks a mic button and speaks natural language programming instructions.  
2. Speech is transcribed via the **Web Speech API** (browser-native, no backend needed).  
3. The transcript is converted into clean, compiler-compatible code by a **Voice Parser** (also using Groq).  
4. The generated code is dropped into the existing textarea and can be compiled normally.

---

## Architecture

```
User speaks → Web Speech API (browser mic)
                        ↓
              Raw transcript string
                        ↓
        VoiceToCodeParser (Groq LLaMA prompt)
                        ↓
         Clean code (e.g. "x = input()")
                        ↓
    Inserted into CodeInput textarea
                        ↓
    Existing compiler pipeline (unchanged)
```

No new backend is needed. Everything runs client-side using the Groq API key already present in `Service.js`.

---

## Proposed Changes

### New Files

---

#### [NEW] `src/services/VoiceParser.js`

A dedicated service that:
- Takes a raw speech transcript string
- Sends it to Groq with the exact Voice-to-Code system prompt from the user's spec
- Returns clean generated code
- Falls back to a local rule-based parser if Groq fails

Key rules implemented locally (as fallback):
| Speech Pattern | Code Output |
|---|---|
| "take input in x" | `x = input()` |
| "x equals y plus 10" | `x = y + 10` |
| "total equals price plus rate times 60" | `t1 = rate * 60` / `t2 = price + t1` / `total = t2` |
| Noise filtering (uh, please, can you…) | stripped |

---

#### [NEW] `src/hooks/useVoiceInput.js`

A custom React hook that wraps the **Web Speech API**:
- `isListening` — boolean state
- `transcript` — last raw transcript
- `startListening()` / `stopListening()`
- `isSupported` — checks if browser supports SpeechRecognition
- Auto-stops after silence (interimResults for live feedback)
- Calls `onTranscript(text)` callback when speech ends

---

#### [NEW] `src/components/VoiceInput.jsx`

A self-contained UI component that will be embedded inside `CodeInput.jsx`:
- **Mic button** with animated pulse ring when recording
- **Live transcript preview** shown in a floating bubble below the button
- **"Converting…" spinner** while Groq processes the transcript
- **Generated code preview** badge before inserting to textarea
- Status states: `idle` → `listening` → `processing` → `done` / `error`
- Styled consistently with the existing Tailwind glassmorphism design
- Graceful fallback message if browser doesn't support Speech API

---

### Modified Files

---

#### [MODIFY] [CodeInput.jsx](file:///c:/Users/Arun%20Kumar/Desktop/compiler-design-main/src/components/CodeInput.jsx)

**Changes:**
- Import and render `<VoiceInput>` component
- Pass `onCodeGenerated(code)` callback that calls `setLocalCode` + `onChange`
- Add a visual separator between the mic section and the textarea
- Update the header subtitle: *"Type or speak your code"*
- The textarea remains fully functional — voice just pre-fills it

**Placement:** The `VoiceInput` component will appear between the header row and the textarea, as a collapsible voice panel.

---

#### [MODIFY] [Service.js](file:///c:/Users/Arun%20Kumar/Desktop/compiler-design-main/src/services/Service.js)

**Changes:**
- Export `GROQ_API_KEY` and `GROQ_API_URL` as named constants so `VoiceParser.js` can import and reuse them (avoids duplicating the key).

---

## UI Design

### Voice Panel (inside CodeInput card)

```
┌─────────────────────────────────────────────────────┐
│  🎙  Voice to Code                    [▶ Start]     │
│                                                     │
│  "take input in x and assign y equals x plus 5"    │  ← live transcript
│                                                     │
│  ✨ Generated:                                      │
│  x = input()                                        │
│  y = x + 5                                         │
│                                                     │
│              [Insert into Editor]                   │
└─────────────────────────────────────────────────────┘
```

- Mic button glows purple/violet while listening (pulse animation)
- Transcript appears character-by-character (interim results)
- On silence: auto-stop, send to Groq, show "Converting…"
- Show generated code in a styled `<pre>` box with an "Insert" button
- Insert button fills the textarea and scrolls to it

---

## Voice-to-Code Prompt Strategy

The Groq prompt for `VoiceParser.js` will implement all rules from the spec:

- Language: Python-like simple syntax
- Variable naming: spoken words → valid identifiers (`total sum` → `total_sum`)
- Input handling: `take input in x` → `x = input()`
- Arithmetic mapping: plus/minus/times/divide/modulo
- TAC decomposition for complex expressions
- Noise filtering: `uh`, `please`, `can you`, `I want to`
- Output: ONLY code, no markdown, no comments

---

## Open Questions

> [!IMPORTANT]
> **Should voice auto-trigger compilation?**  
> After inserting generated code, should the app automatically click "Analyze Code", or require the user to click manually?  
> **Recommended:** Manual click (safer UX, lets user review generated code first).

> [!NOTE]
> **Web Speech API Browser Support**  
> The Web Speech API works in Chrome and Edge. It does NOT work in Firefox. Since this is a dev/demo project, Chrome is assumed. A clear "Use Chrome/Edge" notice will be shown in Firefox.

> [!NOTE]
> **No extra npm packages needed**  
> The Web Speech API is browser-native. No library installation required.

---

## Verification Plan

### Browser Testing
1. Open the app in Chrome
2. Click the mic button — verify it prompts for microphone permission
3. Say: *"take input in x"* → verify generated code is `x = input()`
4. Say: *"total equals price plus rate times 60"* → verify TAC output
5. Click Insert → verify textarea is filled correctly
6. Click Analyze Code → verify full compiler pipeline runs on the voice-generated code

### Edge Cases
- Say nothing / silence → verify graceful timeout
- Say noise words only (e.g., "uh please can you") → verify empty/minimal output
- Firefox → verify "unsupported browser" notice appears
