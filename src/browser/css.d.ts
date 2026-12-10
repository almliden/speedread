// Text imports of stylesheets (esbuild's "text" loader), used by the browser overlay.
declare module '*.css' {
  const css: string;
  export default css;
}
