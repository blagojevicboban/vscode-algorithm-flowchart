# Algorithm Flowchart for VS Code

[![Marketplace](https://img.shields.io/visual-studio-marketplace/v/blagojevicboban.algorithm-flowchart?label=Marketplace)](https://marketplace.visualstudio.com/items?itemName=blagojevicboban.algorithm-flowchart)
[![Open VSX](https://img.shields.io/open-vsx/v/blagojevicboban/algorithm-flowchart?label=Open%20VSX)](https://open-vsx.org/extension/blagojevicboban/algorithm-flowchart)

Draws a **flowchart** for the code in your editor and **runs it step by step**. Made for teaching and learning
algorithms: you see which block runs, the variables, the output, the calls and the arrays.

It uses the same engine as the Moodle plugins
[tiny_algorithm](https://github.com/blagojevicboban/moodle-tiny_algorithm) and
[filter_algorithm](https://github.com/blagojevicboban/moodle-filter_algorithm).

![The flowchart of a program while it runs: the running block, the branch taken, the console and the variables](media/screenshot-flowchart-run.png)

![The editor and the panel: Show Flowchart and Run Tests above the code, the values of the variables at the end of the lines, the line that runs](media/screenshot-editor.png)

## Languages

Python, JavaScript, TypeScript, C, C++, Java, C# and pseudocode (`.alg`, `.pseudo`; `end if`, `<-`, `:=`, `then`, Serbian keywords too).

JavaScript and TypeScript: functions (also arrow functions in `const f = ...`), `let`/`const`, `if`, `for` (counting loops become For blocks), `for...of`, `while`, `do...while`, `switch`, arrays and `Array(n)`, template strings, `console.log`, `prompt()` / `readlineSync.question()` for input. A ternary or `Math.max`/`Math.min` of two values is drawn as an if/else when it is a whole statement. `let a = []` with `a.push(x)` makes an array that grows. Not read (kept as a comment with a warning): classes, objects, `splice` and other array methods, closures, `async`, destructuring.

Also Scratch 3 projects (**Algorithm: Open Scratch Project (.sb3)**, or right-click an `.sb3` file): the project is read as pseudocode, which opens next to the flowchart. Also Flowgorithm (`.fprg`) and draw.io (`.drawio`) diagrams: open the file and run Show Flowchart; the diagram is drawn and runs like code (its blocks do not jump to a line, there is none). A draw.io file with several pages opens its first page.

The importer understands the basic part of a language: variables, arrays, loops, conditions, functions, input and output.
Anything it does not understand (classes, libraries, templates) is kept as a comment block and listed as a warning in
the **Problems** panel.

## How to use

1. Open a Python, JavaScript, TypeScript, C, C++, Java, C# or pseudocode file.
2. Run **Algorithm: Show Flowchart** from the Command Palette (type `>` first), from the button in the editor title,
   or from the right-click menu of the editor or of a file in the Explorer.
3. Edit the code: the flowchart redraws while you type.

| Feature | What it does |
|---|---|
| Click a block | Jumps to its line of code; **Alt+click** sets or clears a breakpoint (red dashed block), Run stops there |
| Cursor in the editor | Marks the block (blue) |
| **Run / Pause / Back / Step / Reset** | Runs the algorithm; speed from Slow to Instant; the running block (yellow) and its line are marked, the branch taken is green. **Back** goes one step back (the run is repeated with the same Random numbers and the same input) |
| Input values | A box under the console: values for the Input blocks, one per line, used before you are asked |
| Console | Output, and an input field when the algorithm reads a value |
| CodeLens | **Show Flowchart** above every function opens the panel on it; **Run Tests** at the top of a file that has a tests file (setting `algorithm.codeLens`) |
| Inline values | The values of the variables at the end of the lines of code while the algorithm runs, like a debugger; the line that runs is marked (setting `algorithm.inlineValues`) |
| Variables, Trace table | Values at the current step, changed values highlighted; one trace row per change |
| Call tree | Calls of functions as a tree, returned values, repeated calls in orange (a memory would skip them) |
| Arrays | Bars, stack, queue, binary tree (heap) or matrix; index variables over the elements, reads, writes, swaps, comparison counters; `@range low high` in a block comment marks a range |
| **Complexity** | Counts the steps for several sizes `n` and names the growth: O(1), O(log n), O(n), O(n log n), O(n²), O(n³). The size is a variable such as `n = 10` or the first input |
| **Tests** | Runs the algorithm on the test cases in `<file>.tests.json` next to the code: `[{"name": "sum of 4", "inputs": "4", "expected": "10"}]` (inputs one value per line). Shows PASS or FAIL and the expected and actual output of a failure; "Add this run as a test" saves a finished run as a new test |
| **Generate Code in Another Language** | Writes the same algorithm in Python, C, C++, Java, C#, JavaScript, TypeScript, PHP, Pascal or pseudocode |
| **Export** | **SVG**: every function in one picture with the algorithm inside, [Moodle](https://github.com/blagojevicboban/moodle-tiny_algorithm) (tiny_algorithm) opens it again for editing. **draw.io**: a `.drawio` file, one page per function, arrows glued to the boxes. **Flowgorithm**: a `.fprg` file; what Flowgorithm cannot express exactly is listed after saving. **Scratch**: a Scratch 3 project (`.sb3`), `Main` under the green flag, other functions as My Blocks; arrays become lists, a returned value goes into the variable "return value", Break and Continue use flags, a matrix is one list; records are left out and listed. draw.io and Flowgorithm files open again here |

### Arrays, calls and complexity

![A bubble sort: the elements as bars, the index variable j over the element, the swap in green, the counters](media/screenshot-arrays.png)

![The call tree of a recursive Fibonacci function: returned values, repeated calls in orange](media/screenshot-calltree.png)

![The Complexity result: the growth O(n squared) with the steps for each size n](media/screenshot-complexity.png)

![The Tests panel: three tests pass, one fails and shows the expected and the actual output](media/screenshot-tests.png)

## Commands

- `Algorithm: Show Flowchart`
- `Algorithm: Generate Code in Another Language`
- `Algorithm: Export Flowchart as SVG`
- `Algorithm: Export Flowchart as draw.io`
- `Algorithm: Export Flowchart as Flowgorithm`
- `Algorithm: Export Flowchart as Scratch`
- `Algorithm: Open Scratch Project (.sb3)`

## Settings

- `algorithm.liveUpdate` (default on): redraw while typing.
- `algorithm.codeLens` (default on): show Show Flowchart and Run Tests above the functions.
- `algorithm.inlineValues` (default on): show the values of the variables at the end of the lines of code while the algorithm runs.
- `algorithm.language`: `auto` (the display language of VS Code), `en`, `sr_lt` (Srpski) or `sr_cr` (Српски). The panel, the messages and the run errors follow it; the text inside the diagram blocks is the same in every language.

![The same panel in Serbian](media/screenshot-serbian.png)

## Privacy

Everything runs on your computer. The extension makes no network requests and collects no data.

## Development

The engine lives in the `moodle-tiny_algorithm` repository and is bundled by esbuild; check out both repositories side by
side:

```
git clone https://github.com/blagojevicboban/moodle-tiny_algorithm.git
git clone https://github.com/blagojevicboban/vscode-algorithm-flowchart.git
cd vscode-algorithm-flowchart
npm install
npm run build      # dist/extension.js
npm test
npm run package    # .vsix
```

Press F5 to start an Extension Development Host. The commands exist only in that window.

The screenshots above are made from the real panel page with the real state of a run: `node tools/screenshots.mjs <dir>` writes
one HTML page per picture (dark theme); photograph them with a headless browser, for example
`msedge --headless=new --window-size=760,900 --screenshot=out.png file:///<dir>/arrays.html`.

## License

GPL v3 or later, the same as the Moodle plugins.
