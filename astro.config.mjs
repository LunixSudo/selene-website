import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://selene.games",
  output: "static",
  trailingSlash: "always",
  build: { inlineStylesheets: "never" },
  markdown: { syntaxHighlight: false },
  devToolbar: { enabled: false },
  security: {
    csp: {
      directives: [
        "default-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
        "img-src 'self'",
        "font-src 'self'",
        "connect-src https://api.github.com/repos/LunixSudo/selene-launcher/releases/latest",
      ],
      scriptDirective: { resources: ["'self'"] },
      styleDirective: { resources: ["'self'"] },
    },
  },
});
