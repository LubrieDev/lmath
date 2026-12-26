export const PLANTILLAS_TENSOR: readonly { readonly clave: "polares" | "esfera" | "toro" | "schwarzschild" | "flrw"; readonly icono: "plane" | "sphere" | "surface_3d" | "circle" | "space_curve"; readonly codigo: string }[] = [
  { clave: "polares", icono: "plane", codigo: `coords: r, \\theta
ds^2 = dr^2 + r^2 d\\theta^2
christoffel
geodesics
v^i = (r, 1)
\\nabla_i v^i` },
  { clave: "esfera", icono: "sphere", codigo: `coords: \\theta, \\phi
ds^2 = R^2 d\\theta^2 + R^2 \\sin^2\\theta d\\phi^2
christoffel
ricci
scalar
check R_{ij} = \\frac{1}{R^2} g_{ij}` },
  { clave: "toro", icono: "surface_3d", codigo: `coords: u, v
embed: x = (b + a\\cos u)\\cos v, y = (b + a\\cos u)\\sin v, z = a\\sin u
christoffel
scalar
volume` },
  { clave: "schwarzschild", icono: "circle", codigo: `coords: t, r, \\theta, \\phi
ds^2 = -(1 - 2M/r) dt^2 + dr^2/(1 - 2M/r) + r^2 (d\\theta^2 + \\sin^2\\theta d\\phi^2)
christoffel
ricci
kretschmann` },
  { clave: "flrw", icono: "space_curve", codigo: `functions: a(t)
coords: t, r, \\theta, \\phi
metric: diag(-1, a(t)^2/(1 - k r^2), a(t)^2 r^2, a(t)^2 r^2 \\sin^2\\theta)
ricci
scalar
einstein
check \\nabla_i G^{ij} = 0` },
];
