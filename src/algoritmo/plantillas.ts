export const PLANTILLAS: readonly { readonly clave: "cuadratica" | "euclides" | "newton" | "biseccion" | "interes"; readonly icono: "roots" | "loop" | "derivative" | "graph" | "table"; readonly codigo: string }[] = [
  { clave: "cuadratica", icono: "roots", codigo: `input a = 1
input b = -3
input c = 2
D = b^2 - 4a*c
x1 = (-b + sqrt(D)) / (2a)
x2 = (-b - sqrt(D)) / (2a)
f(x) = a*x^2 + b*x + c
check x1 + x2 = -b/a
check x1 * x2 = c/a
A1: x
B1: f(x)
A2: -4
A3:A12 = A2 + 1
B2:B12 = f(A2)
plot A2:A12, B2:B12` },
  { clave: "euclides", icono: "loop", codigo: `input m = 252
input n = 105
steps
  a = m
  b = n
  while b > 0
    r = a mod b
    a = b
    b = r
  end
  show a
end
check a = gcd(m, n)` },
  { clave: "newton", icono: "derivative", codigo: `input x0 = 1
f(x) = x^3 - x - 1
g(x) = diff(f(t), t, x)
steps
  x = x0
  for k = 1 to 6
    x = decimal(x - f(x)/g(x))
    A[k] = k
    B[k] = x
  end
end
plot A1:A6, B1:B6` },
  { clave: "biseccion", icono: "graph", codigo: `input a = 1
input b = 2
f(x) = x^2 - 2
steps
  p = a
  q = b
  repeat 12
    m = (p + q)/2
    if f(p)*f(m) <= 0
      q = m
    else
      p = m
    end
  end
  show p, q
end
check p^2 <= 2 and 2 <= q^2` },
  { clave: "interes", icono: "table", codigo: `input C = 1000
input i = 5%
A1: n
B1: C(1+i)^n
A2: 0
A3:A12 = A2 + 1
B2:B12 = decimal(C*(1 + i)^A2)
plot A2:A12, B2:B12` },
];
