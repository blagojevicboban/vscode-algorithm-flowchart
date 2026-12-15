# Changelog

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
