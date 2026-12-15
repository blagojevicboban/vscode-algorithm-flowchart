# Changelog

## 0.12.11

- **Open a Scratch project:** the command **Algorithm: Open Scratch Project (.sb3)** (also in the Explorer menu of an `.sb3` file) reads a Scratch 3 project (or its `project.json`) and opens it as pseudocode next to the flowchart; it runs like any code. Blocks without a counterpart are kept as comments and listed in a message.

## 0.12.10

- Tests of the host for the four exports (SVG, draw.io, Flowgorithm, Scratch): the files written, a cancelled dialog writes nothing, and the warning of the Scratch export is shown in the language of the panel.

- The warnings of the Scratch export are translated (English, Serbian Latin and Cyrillic).
- Open VSX: a workflow that publishes a version tag to open-vsx.org (needs the secret `OVSX_PAT`), and badges in the README.

## 0.12.9

- **Scratch export: matrices.** A two-dimensional array becomes one list, row after row (the element `m[i, j]` is item `i * columns + j + 1`). Only records are still left out.

## 0.12.8

- **Scratch export: Break and Continue** (two flags per loop; the rest of the loop body runs only while no jump has been made), and a declared text variable starts empty.
- The exporter is tested with a small interpreter of Scratch blocks: seven programs (loops, nested loops with break and continue, functions with results, arrays, text) give the same output as the algorithm.

## 0.12.7

- **Scratch export: functions that return a value.** `return x` stores x in the variable "return value" and stops the script of the block; a call used in an expression (also several, also in arguments) is made before the statement and its result is kept in a variable of its own. A recursive function that returns a value gets a warning: Scratch variables are shared by all calls, so the result can be wrong. A call in a loop condition is still not exported.

## 0.12.6

- README: all screenshots made again with the current panel (white background across the width, the F branch of an If with its horizontal run, one arrow where branches meet).

## 0.12.5

- README: new screenshots (the editor with CodeLens and the values at the end of the lines, next to the panel; all panel pictures made again with the corrected lines).

## 0.12.4

- **Run no longer waits a minute when the worker thread does not start** (seen when the extension runs under the debugger, F5: the message was "timeout"): the worker must answer a first check within 5 seconds, otherwise the algorithm runs in the editor process itself. Normal use is unchanged.

## 0.12.3

- **New icon:** Start, If with the T and F branches, Stop.
- **Scratch export: arrays become lists** (declare, read and write an element, `Append`); matrices are still left out and listed.
- The F branch of an If leaves the diamond with a short horizontal run like the T branch (also when the Else is empty); needs the layout of tiny_algorithm after 2026-12-15.

## 0.12.2

- An error while the algorithm runs is shown as a message (it was swallowed and Run just stopped), and the values at the end of the lines can no longer stop a run.

## 0.12.1

- The white background of the flowchart fills the whole width of the panel (it was a card of a fixed width with black on the right).
- Where the two branches of an If meet, the two arrowheads that pointed at each other are gone (needs the layout of tiny_algorithm after 2026-12-15).
- A branch that ends with Return, Break or Continue no longer draws a line into the join.

## 0.12.0

- **Export to Scratch:** the command **Algorithm: Export Flowchart as Scratch** saves a Scratch 3 project (`.sb3`): `Main` under the green flag, the other functions as My Blocks. Exported: variables, Input (ask and answer), Output (say), if / else, while, do...while, for, switch, the operators and the math functions. What Scratch cannot say (arrays, return values, break and continue, records, files, turtle) is left out and listed in a message after saving. The project opens again with the Scratch importer of this extension and of the Moodle plugin.

## 0.11.0

- **Export to Flowgorithm:** the command **Algorithm: Export Flowchart as Flowgorithm** saves a `.fprg` file (all functions). What Flowgorithm cannot express exactly (early return, break and continue, switch, some built-in functions) is listed in a message after saving. The file opens again here and in Flowgorithm.

## 0.10.0

- **Export to draw.io:** the command **Algorithm: Export Flowchart as draw.io** saves a `.drawio` file, one page per function, with the same layout as the panel: boxes with their text and arrows glued to them (so they follow when a box is moved in draw.io). The file opens again with the importer of this extension (a file with several pages: the first page).

## 0.9.0

- **CodeLens above the functions:** every function (Python, JavaScript, TypeScript, C, C++, Java, C#) gets a **Show Flowchart** lens that opens the panel on that function. A file with a `<file>.tests.json` also gets **Run Tests** at the top. Setting `algorithm.codeLens` (default on).

## 0.8.0

- **Inline values:** while the algorithm runs, the values of the variables appear at the end of the lines of code, like in a debugger: `s = s + i    i = 3, s = 6`. A line that ran shows the values after it ran, the line that is about to run shows the values it starts with. Works at every speed, also Instant. Cleared by Reset and when the code changes. Setting `algorithm.inlineValues` (default on).

## 0.7.0

- **Arrays that grow:** `[]` with `push(x)` in JavaScript and TypeScript, and `[]` with `append(x)` in Python, make an array that grows (the call `Append(a, x)` of the algorithm; needs the engine of tiny_algorithm with `Append`).

## 0.6.0

- **JavaScript and TypeScript:** the flowchart of `.js`, `.mjs`, `.jsx`, `.ts` and `.tsx` files. The code is parsed (acorn), written as Python text with a table of source lines, and read by the Python importer of the Moodle plugin, so the types come from the values and every block jumps to its JavaScript line. TypeScript types (annotations, `as`, `interface`, `type`) are removed first.
- Read: functions and arrow functions, `let`/`const`, `if`, `for`, `for...of`, `while`, `do...while`, `switch`, arrays, `Array(n)`, matrices with `Array.from`, template strings, `console.log`, `prompt()`, ternary and `Math.max`/`Math.min` as a whole statement. Anything else (classes, objects, array methods other than `push`, closures) is kept as a comment and listed in Problems with the JavaScript text.
- Samples: `samples/sum.js`, `samples/sum.ts`.

## 0.5.0

- **Worker thread:** the run (Run, Step, Back, speed Instant), the tests and the complexity estimate now run in a worker thread, so a long or endless algorithm no longer freezes VS Code. Pause, Reset and editing the code still work while it runs.
- A worker that does not answer within a minute is replaced by a new one.

## 0.4.0

- **Flowgorithm and draw.io files:** open a `.fprg` or `.drawio` file and use Show Flowchart: the diagram is imported (same importers as the Moodle plugin), drawn, and runs with Run, Step and Back. Generate Code in Another Language works too. A diagram has no source lines, so its blocks do not jump to a line of code.
- Samples: `samples/sum.fprg`, `samples/sum.drawio`.

## 0.3.0

- **Tests:** the Tests button runs the algorithm on the test cases in the file next to the code (`<file>.tests.json`, an array of `{name, inputs, expected}`; `inputs` one value per line). Each test shows PASS or FAIL, and for a failure the expected and the actual output. A step limit stops endless loops.
- **Add this run as a test:** finish a run (with the input values typed or given in advance) and press the button: the values and the output of the run are saved as a new test.
- Same test engine as the Moodle plugin, so a tests file is easy to carry to a question.

## 0.2.0

- **Back:** a button goes one step back. The run is repeated with the same Random numbers and the same input values, so the state is exactly the same as before.
- **Breakpoints:** Alt+click on a block sets or clears one; Run stops on it.
- **Input values in advance:** a box under the console; the values are used by the Input blocks before you are asked, and a value entered before a step back is used again.
- **Export for Moodle:** Export Flowchart as SVG now writes every function in one SVG with the algorithm inside, so Moodle (tiny_algorithm) opens it for editing.
- **Serbian:** the panel, the messages and the run errors in Serbian (Latin and Cyrillic); setting `algorithm.language`, default follows the display language of VS Code.

## 0.1.1

- README with screenshots; the input row is hidden until the algorithm asks for input.

## 0.1.0

First version.

- Flowchart of Python, C, C++, Java, C# and pseudocode, redrawn while typing; importer warnings in Problems.
- Click a block to jump to its line; the cursor marks the block.
- Run, Pause, Step, Reset with speed; console with input; variables; trace table.
- Call tree, arrays (bars, stack, queue, tree, matrix), complexity estimate.
- Generate code in another language; export SVG; context menu in the editor and the Explorer.
