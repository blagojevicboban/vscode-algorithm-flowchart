interface Item { name: string; qty: number }
type Num = number;

function factorial(n: number): number {
    return n <= 1 ? 1 : n * factorial(n - 1);
}

const add = (a: number, b: number): number => a + b;

let total: number = 0;
for (let i: number = 1; i <= 5; i++) {
    total = add(total, factorial(i));
}
console.log(`total = ${total}`);
const x = total as number;
switch (x % 3) {
    case 0:
        console.log("zero");
        break;
    case 1:
    case 2:
        console.log("other");
        break;
    default:
        console.log("never");
}
