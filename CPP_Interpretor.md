# CodeQuest C++ Interpreter

A small interpreter, written in plain JavaScript, that runs a **limited subset of C++**. It does not compile to machine code and does not need `g++`. It reads the source text, builds a syntax tree, and executes that tree.

It exists in two copies:

| Copy | Used by | Location |
|---|---|---|
| Game version | The student coding game (frontend) | `Frontend/src/Student/Student_Components/game/cppInterpreter.js` |
| Contest version | The backend `local` judging engine | Backend copy of the same file |

> It is not a real C++ compiler. A program that runs here can behave differently under `g++`, and many valid C++ programs will be rejected. See [Differences from real C++](#9-differences-from-real-c).

---

## Contents

1. [Game vs contest version](#1-game-vs-contest-version)
2. [Quick start](#2-quick-start)
3. [API reference](#3-api-reference)
4. [Supported language](#4-supported-language)
5. [Not supported](#5-not-supported)
6. [Input and output](#6-input-and-output)
7. [Execution limits](#7-execution-limits)
8. [Errors](#8-errors)
9. [Differences from real C++](#9-differences-from-real-c)
10. [Architecture](#10-architecture)
11. [Using it for judging](#11-using-it-for-judging)
12. [Known issues and suggested fixes](#12-known-issues-and-suggested-fixes)
13. [Extending the interpreter](#13-extending-the-interpreter)
14. [Test checklist](#14-test-checklist)

---

## 1. Game vs contest version

The language and runtime logic are the same. The differences are:

| | Game | Contest |
|---|---|---|
| `STEP_LIMIT` (per turn) | 20,000 | 3,000,000 |
| Message for unsupported words | `... is not supported in this game yet` | `... is not supported by the basic C++ runner yet` |
| Message for arrays | `arrays are not supported in this game yet` | `arrays are not supported by the basic C++ runner yet` |

The contest version still says "game" in two messages: the `cin.<method>` error and the `only int main() is supported in this game` error.

**Any fix or new feature must be applied to both files**, or the game and contests will disagree about what a valid program is.

---

## Step Limit

The **step limit** is the maximum amount of work your C++ program is allowed to do before the interpreter forcibly stops it.

### Why it is needed

Look at this program:

```cpp
int main() {
    while (true) { }
}
```

It never ends. Without a limit, the browser tab in the game would freeze, and in a contest the server would be stuck on this one submission. With a limit, the interpreter stops it and reports:

```text
your program ran for too long. Check for an endless loop that never reads input
```

### How it works

Think of it as a fuel tank. At the start of a turn the tank is filled with `STEP_LIMIT` units, and each piece of work uses 1 unit. If the program needs more after the tank is empty, it is stopped.

One step is used for:

- each statement that runs (`int x = 5;`, `sum += i;`, `cout << sum;`, an `if`, a `{ }` block)
- each round of a loop, in addition to the statements inside it

### Counting a real program

```cpp
int main() {
    int sum = 0;
    for (int i = 0; i < 3; i++) {
        sum += i;
    }
    cout << sum;
}
```

| What runs | Steps |
|---|---|
| The `main` block | 1 |
| `int sum = 0` | 1 |
| The `for` statement | 1 |
| `int i = 0` | 1 |
| 3 rounds × 4 (round, block, `sum += i`, `i++`) | 12 |
| `cout << sum` | 1 |
| **Total** | **17** |

17 is far below the limit, so the program runs normally and prints `3`.

### Game and contest limits

| | Game | Contest |
|---|---|---|
| Step limit | 20,000 | 3,000,000 |
| Rounds of the `for` loop above | about 5,000 | about 750,000 |

| Loop condition | Game | Contest |
|---|---|---|
| `i < 1000` | Runs | Runs |
| `i < 100000` | Stopped | Runs |
| `i < 1000000` | Stopped | Stopped |

### Per turn

A turn is one run of the program until it either ends or stops to wait for input at `cin`. When new input arrives, the tank is filled again. So a guessing game can go on for many rounds, as long as no single turn uses too much.

### It is not a time limit

The interpreter counts steps, not seconds. One statement with a very long calculation still counts as 1 step, so the backend should also have a real time limit for contest submissions.

## 2. Quick start

### Read all input at once

```js
import { compile, createSession } from "./cppInterpreter.js";

const source = `
#include <iostream>
using namespace std;

int main() {
    int n, sum = 0;
    cin >> n;
    for (int i = 0; i < n; i++) {
        int x;
        cin >> x;
        sum += x;
    }
    cout << sum << endl;
    return 0;
}`;

const compiled = compile(source);

if (!compiled.ok) {
  console.log(`Line ${compiled.error.line}: ${compiled.error.message}`);
} else {
  const session = createSession(compiled.program);
  const tokens = "3\n1 2 3".split(/\s+/).filter(Boolean);
  const result = session.turn(tokens);
  // { output: "6\n", finished: true, error: null }
}
```

### Interactive, turn by turn

The program pauses when `cin` needs a value and resumes on the next `turn()`.

```js
const source = `
int main() {
    int secret = 7, g;
    while (true) {
        cin >> g;
        if (g == secret) { cout << "correct" << endl; break; }
        cout << (g < secret ? "higher" : "lower") << endl;
    }
}`;

const session = createSession(compile(source).program);

session.turn([]);     // { output: "",          finished: false, error: null }
session.turn(["3"]);  // { output: "higher\n",  finished: false, error: null }
session.turn(["9"]);  // { output: "lower\n",   finished: false, error: null }
session.turn(["7"]);  // { output: "correct\n", finished: true,  error: null }
```

---

## 3. API reference

The module exports three things.

### `compile(source: string)`

Tokenizes and parses the program. Nothing is executed.

| Result | Shape |
|---|---|
| Success | `{ ok: true, program }` |
| Failure | `{ ok: false, error: { line, message } }` |

Only the **first** error is reported. Exceptions that are not interpreter errors (for example a JavaScript stack overflow) are re-thrown.

### `createSession(program)`

Creates one independent run of a compiled program. It returns an object with one method.

### `session.turn(tokens: string[])`

Adds `tokens` to the input queue and runs until the program ends, fails, or needs more input.

| Field | Meaning |
|---|---|
| `output` | Text printed **during this turn only** |
| `finished` | `true` if the program ended or failed, `false` if it is waiting for input |
| `error` | `null`, or `{ line, message }` for a runtime error |

Notes:

- Output printed before a runtime error is still returned.
- Tokens that are not read stay queued for later turns.
- Calling `turn()` after the program has finished returns empty output and the same error.

### `STEP_LIMIT`

The number of execution steps allowed in one turn.

---

## 4. Supported language

### Program structure

```cpp
#include <iostream>      // any line starting at '#' is skipped
using namespace std;     // 'using' lines are skipped (before main only)

int main() {             // int main(void) also works
    // statements
    return 0;            // the value is evaluated by the parser but ignored at run time
}
```

Exactly one function, `int main()`, is allowed. There are no global variables.

### Types

| Written as | Stored as | Default value |
|---|---|---|
| `int`, `long`, `long int`, `long long`, `long long int` | `int` (a JavaScript number, truncated) | `0` |
| `float`, `double` | `double` | `0` |
| `bool` | `bool` (`0` or `1`) | `0` |
| `string` | `string` | `""` |

Several variables can be declared together: `int a = 1, b, c = a + 2;`

### Literals

| Kind | Examples |
|---|---|
| Integer | `0`, `42` |
| Decimal | `3.14`, `0.5` |
| Boolean | `true`, `false` |
| String | `"hello"` |
| Character | `'a'` (treated as a one-character **string**) |
| Escapes | `\n`, `\t`, `\0`; any other `\x` becomes `x` |

### Operators, highest precedence first

| Level | Operators |
|---|---|
| Unary | `-` `+` `!` |
| Multiplicative | `*` `/` `%` |
| Additive | `+` `-` |
| Relational | `<` `>` `<=` `>=` |
| Equality | `==` `!=` |
| Logical AND | `&&` (short-circuits) |
| Logical OR | `\|\|` (short-circuits) |
| Ternary | `? :` |

Statement-only operators: `=` `+=` `-=` `*=` `/=` `%=` `++` `--`

These change a variable but **do not produce a value**, so `a = b = 0;` and `x = i++;` are errors.

### Strings

`+`, `+=`, `==`, `!=`, `<`, `<=`, `>`, `>=` work between two strings. Mixing a string and a number is a runtime error.

### Control flow

- `if` / `else if` / `else`
- `while`
- `for (init; condition; step)`, where each of the three parts is optional. `init` and `step` accept one statement each
- `break`, `continue`
- `return`
- Blocks `{ }` with their own scope; inner variables may shadow outer ones

### Built-in functions

| Function | Arguments | Result type |
|---|---|---|
| `min(a, b)` | 2 numbers | `double` if either is `double`, else `int` |
| `max(a, b)` | 2 numbers | same rule |
| `abs(a)` | 1 number | same rule |

`std::` is removed by the lexer, so `std::cout` and `std::max` work.

---

## 5. Not supported

| Feature | Example | What the user sees |
|---|---|---|
| User functions | `int f(int x)` before `main` | `start your program with int main()...` or a syntax error |
| Arrays | `int a[10];` | arrays are not supported |
| Containers and classes | `vector`, `map`, `set`, `struct`, `class` | not supported |
| Other types | `char`, `short`, `unsigned`, `signed`, `auto`, `void`, `const` | not supported |
| Other control flow | `switch`, `do`, `goto` | not supported |
| Reading until EOF | `while (cin >> x)` | `'cin' was not declared in this scope` |
| Line input | `getline(cin, s)` | `'getline' was not declared...` |
| String members | `s.length()`, `s[0]` | syntax error |
| Casts | `(int)x`, `int(x)` | `'int' was not declared...` |
| Bit operations | `&`, `\|`, `<<`, `>>` in expressions | syntax error |
| `^`, `~` | `a ^ b` | `stray '^' in program` |
| Comma operator | `for (i = 0, j = 0; ...)` | syntax error |
| Output formatting | `fixed`, `setprecision(2)` | not declared |
| Scientific, suffix, hex numbers | `1e9`, `100LL`, `0x1F` | syntax error |
| Short decimals | `.5`, `5.` | syntax error |
| Macros and aliases | `#define N 100`, `using ll = long long;` | the line is skipped, then the name is "not declared" |
| Math library | `sqrt`, `pow`, `swap` | not declared |

---

## 6. Input and output

### `cin`

```cpp
cin >> a >> b;
cin.ignore();     // accepted, does nothing
```

The caller splits input into tokens. Each `>>` consumes one token.

| Target type | Accepted token |
|---|---|
| `int` | Optional `-` followed by digits. `+5` and `3.0` are rejected |
| `bool` | Same as `int`; any non-zero value becomes `1` |
| `double` | Anything JavaScript `Number()` can parse |
| `string` | Any token |

When the queue is empty the program **pauses**. There is no end-of-file signal.

### `cout`

```cpp
cout << "Sum: " << a + b << endl;
cout << (a < b) << "\n";   // comparisons need parentheses
```

| Value | Printed as |
|---|---|
| `int`, `bool` | plain number (`true` prints `1`) |
| `double` | rounded to 6 significant digits, trailing zeros removed |
| `string` | the text |

---

## 7. Execution limits

### In short

The step limit is the **most work a program may do in one turn** before the interpreter stops it, so that an endless loop such as `while (true) {}` can't freeze the browser or server.

- **Game:** 20,000 steps, about 5,000 iterations of a simple `for` loop with `{ }`.
- **Contest:** 3,000,000 steps, about 750,000 iterations of the same loop.

A step is roughly one statement executed or one loop iteration, **not a second of time**. The count resets on every turn.

The rest of this section explains each part in detail.

### What is the step limit?

`STEP_LIMIT` is the **maximum amount of work a program may do in one `turn()`**. The interpreter keeps a counter. It goes down as the program runs, and if it drops below zero the program is stopped with:

```
your program ran for too long. Check for an endless loop that never reads input
```

It exists because a program like this would otherwise never end, freezing the browser tab (game) or the server (contest):

```cpp
while (true) { }
```

| Version | `STEP_LIMIT` | Why |
|---|---|---|
| Game | 20,000 | Game programs are small, so mistakes are caught quickly |
| Contest | 3,000,000 | Contest solutions need much bigger loops |

A step is **not** a second or a line of code. It is counted:

- once for every statement executed (including a `{ }` block)
- once more for every loop iteration

Expressions such as `a + b * c` or a loop condition cost nothing extra.

### Example

```cpp
for (int i = 0; i < 3; i++) {
    sum += i;
}
```

| What runs | Steps |
|---|---|
| The `for` statement | 1 |
| `int i = 0` | 1 |
| Each iteration: loop (1) + block (1) + `sum += i` (1) + `i++` (1) | 4 × 3 = 12 |
| **Total** | **14** |

So a loop like this can run about **5,000** times in the game and **750,000** times in a contest.

Nested loops multiply. Two loops of 1,000 each mean 1,000,000 inner iterations, which exceeds even the contest limit.

### Per turn, not per program

The counter **resets on every `turn()`**. An interactive game can run for hundreds of rounds, as long as each round stays under the limit before the next `cin` pauses it.

### What it does not limit

The step limit is not a time or memory limit. There is **no limit** on seconds, memory, string length or output size.

### Changing it

Edit this line in the relevant copy:

```js
export const STEP_LIMIT = 3000000;
```

A higher value allows longer loops, but an endless loop then takes longer to be stopped.

---

## 8. Errors

### Compile errors (from `compile`)

| Message | Usual cause |
|---|---|
| `expected ';' before 'X'` | Missing semicolon |
| `expected '}' at the end of the program` | Unclosed block |
| `'x' was not declared in this scope` | Typo, out of scope, or unsupported feature |
| `redeclaration of 'x'` | Same name twice in one scope |
| `'else' without a previous 'if'` | Misplaced `else` |
| `break statement not within a loop` | `break` or `continue` outside a loop |
| `missing terminating " character` | Unclosed string |
| `unterminated /* comment` | Unclosed comment |
| `min() needs 2 value(s), but you gave N` | Wrong argument count |

### Runtime errors (from `turn`)

| Message | Cause |
|---|---|
| `division by zero` | Integer `/` or `%` by zero |
| `'%' only works with whole numbers` | `%` with a `double` |
| `you can't mix text and numbers here` | e.g. `"a" + 1` |
| `a number can't be stored in a string` | e.g. `string s = 5;` |
| `text can't be stored in a number` | e.g. `int x = "a";` |
| `could not read a whole number from the input (...)` | Bad input token |
| `your program ran for too long...` | Step limit exceeded |

Type mismatches that `g++` rejects at compile time only appear here **at run time**, and only if that line is executed.

---

## 9. Differences from real C++

| Behaviour | Here | Real C++ |
|---|---|---|
| Integer overflow | No 32-bit wrap; precision is lost above 2^53 | `int` is typically 32-bit; signed overflow is undefined |
| Uninitialized variable | Always `0` or `""` | Local value is indeterminate |
| `'a' + 1` | Runtime error | `98` |
| Double divided by zero | Prints `Infinity` or `NaN` | Usually `inf` or `nan` |
| Large doubles, e.g. `1234567.0` | `1234570` | `1.23457e+06` |
| `(c ? 5 : 2.0) / 2` with `c` true | `2` (keeps the chosen branch's type) | `2.5` |
| `bool b = true; b++;` | `b` becomes `2` | Not allowed since C++17 |
| String used as a condition | True if not empty | Compile error |
| Out of input | Pauses forever | `cin` fails and the program continues |

---

## 10. Architecture

```
source text
    │  tokenize()
    ▼
tokens  { type, value, line }
    │  Parser.parseProgram()
    ▼
syntax tree
    │  execStatement() / evalExpr()
    ▼
{ output, finished, error }
```

### Lexer

`tokenize()` produces tokens of type `id`, `num`, `str`, `op` and `eof`. It skips whitespace, comments and `#` lines, removes `std::`, and tracks line numbers.

### Parser

A recursive descent parser. Each precedence level has its own method, from `parseTernary()` down to `parsePrimary()`. It also checks declarations and scopes using a stack of `Set`s, and tracks loop depth to validate `break` and `continue`.

Main node types:

| Group | Nodes |
|---|---|
| Statements | `block`, `decl`, `assign`, `incdec`, `if`, `while`, `for`, `break`, `continue`, `return`, `cin`, `ignore`, `cout`, `empty` |
| Expressions | `num`, `str`, `bool`, `var`, `unary`, `bin`, `ternary`, `call` |

### Interpreter

- Values are `{ t: type, v: value }`.
- Variables live in a stack of `Map`s, searched from the innermost scope outward.
- `break`, `continue` and `return` travel up as signal objects.
- `execStatement` is a **generator**. When `cin` has no token, it yields `NEED_INPUT`; the whole call stack is frozen and resumes on the next `turn()`. No threads or `async` code are needed.

---

## 11. Using it for judging

A judge must handle **four** outcomes, not two:

```js
function judge(source, input, expected) {
  const compiled = compile(source);
  if (!compiled.ok) return { verdict: "Compilation Error", ...compiled.error };

  const session = createSession(compiled.program);
  const result = session.turn(input.split(/\s+/).filter(Boolean));

  if (result.error) {
    const tooLong = result.error.message.startsWith("your program ran for too long");
    return { verdict: tooLong ? "Time Limit Exceeded" : "Runtime Error", ...result.error };
  }

  if (!result.finished) {
    return { verdict: "Runtime Error", message: "program asked for more input" };
  }

  const normalize = (s) => s.trimEnd().replace(/[ \t]+$/gm, "");
  return {
    verdict: normalize(result.output) === normalize(expected) ? "Accepted" : "Wrong Answer",
  };
}
```

This is an example, not necessarily how the current backend does it. The `error` object has no error code, so the step limit can only be recognised by its message.

---

## 12. Known issues and suggested fixes

These matter most for the **backend**, because contest code is untrusted.

| Issue | Effect | Suggested fix |
|---|---|---|
| Runs synchronously | A heavy submission blocks the Node.js event loop | Run each judgement in a worker thread with a timeout |
| No string or output limit | Repeated `s += s;` can exhaust memory or throw a `RangeError` | Cap string length and total output |
| Very deep or very long expressions | Stack overflow is re-thrown as a JavaScript error | Limit source size and nesting depth; catch errors around the judge |
| `ctx.input.push(...tokens)` | Very large token arrays can overflow the call stack | Append in a loop |
| Expressions cost no steps | The step limit does not bound actual CPU time | Count steps in `evalExpr` or use a timeout |
| Two copies of the code | The versions can drift apart | Share one core module and pass `stepLimit` and the product name as options |

---

## 13. Extending the interpreter

To add a feature:

1. **Lexer:** add any new characters or two-character operators.
2. **Parser:** parse the syntax into a new node type, keeping precedence correct.
3. **Interpreter:** handle the node in `execStatement` or `evalExpr`.
4. **Cleanup:** remove the word from `UNSUPPORTED_WORDS` if it is listed.
5. **Both copies:** apply the change to the game and contest files.
6. **Docs and tests:** update this README.

A new fixed-argument function needs an entry in `BUILTIN_FUNCS` and a branch in the `call` case. The current `call` code falls through to `abs` for any name other than `min` and `max`, so the branch is required.

---

## 14. Test checklist

| Test | Expected |
|---|---|
| `cout << 7 / 2;` | `3` |
| `cout << 7.0 / 2;` | `3.5` |
| `cout << -7 % 3;` | `-1` |
| `cout << 1.0 / 3;` | `0.333333` |
| `int x = 1 / 0;` | Runtime error: division by zero |
| `while (true) {}` | Runtime error: ran for too long |
| `int a[5];` | Compile error: arrays not supported |
| `cin >> n;` with no input | `finished: false` |
| `int x; int x;` | Compile error: redeclaration |

Each snippet goes inside `int main() { ... }`, with variables declared as needed.