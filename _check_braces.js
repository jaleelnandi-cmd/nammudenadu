const fs = require("fs");
const lines = fs.readFileSync("src/components/ListingManager.tsx", "utf8").replace(/\r?\n/g, "\n").split("\n");
console.log("Total lines:", lines.length);

let depth = 0;
let inString = null;
let inLineComment = false;
let inBlockComment = false;

for (let i = 230; i < lines.length; i++) {
  const line = lines[i];
  inLineComment = false;
  for (let j = 0; j < line.length; j++) {
    const ch = line[j];
    const next = line[j + 1];
    const prev = line[j - 1];

    if (inBlockComment) {
      if (ch === "*" && next === "/") { inBlockComment = false; j++; }
      continue;
    }
    if (inLineComment) continue;
    if (inString) {
      if (ch === inString && prev !== "\\") inString = null;
      continue;
    }
    if (ch === "/" && next === "/") { inLineComment = true; break; }
    if (ch === "/" && next === "*") { inBlockComment = true; j++; continue; }
    if (ch === "'" || ch === '"' || ch === "`") { inString = ch; continue; }

    if (ch === "{") depth++;
    if (ch === "}") {
      depth--;
      if (depth === 0) {
        console.log(`ListingManager closed at line ${i + 1}; remaining lines: ${lines.length - (i + 1)}`);
        for (let k = i; k < Math.min(lines.length, i + 15); k++) {
          console.log(`${k + 1}: ${lines[k]}`);
        }
        process.exit(0);
      }
    }
  }
}
console.log("Reached EOF with depth:", depth);
for (let k = Math.max(230, lines.length - 15); k < lines.length; k++) {
  console.log(`${k + 1}: ${lines[k]}`);
}
