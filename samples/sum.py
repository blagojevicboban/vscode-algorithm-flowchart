def is_prime(n):
    if n < 2:
        return False
    i = 2
    while i * i <= n:
        if n % i == 0:
            return False
        i = i + 1
    return True

n = int(input())
for k in range(1, n + 1):
    if is_prime(k):
        print(k)
