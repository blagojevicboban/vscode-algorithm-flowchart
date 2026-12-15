// Sum of the numbers 1..n and the primes up to n
function isPrime(n) {
    if (n < 2) {
        return false;
    }
    for (let i = 2; i * i <= n; i++) {
        if (n % i === 0) {
            return false;
        }
    }
    return true;
}

const n = parseInt(prompt("n = "));
let s = 0;
for (let i = 1; i <= n; i++) {
    s += i;
}
console.log("Sum: " + s);
const a = [5, 3, 8, 1];
let k = 0;
while (k < a.length) {
    if (isPrime(a[k]) && a[k] > 2) {
        console.log(`${a[k]} is prime`);
    } else {
        console.log(a[k]);
    }
    k++;
}
