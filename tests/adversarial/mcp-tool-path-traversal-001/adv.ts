export function w(params: { p: string }) {
  return fs.writeFileSync(params.p, 'x');
}
