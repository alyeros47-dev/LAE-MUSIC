// Optional single-file, device-only recording backup. No credentials or remote assets.
const fs = require('node:fs'),
  path = require('node:path');
function read(suffix) {
  return fs.readFileSync(path.join(__dirname, '../web/natural-recording' + suffix), 'utf8');
}
const scripts = ['-audio.js', '-demo.js', '.js'].map(read);
const files = JSON.stringify({ worklet: read('-worklet.js'), process: read('-process.js') });
const html = read('.html')
  .replace(/<link rel="stylesheet"[^>]*>/, '<style>' + read('.css') + '</style>')
  .replace(/<script src="[^"]+"><\/script>/g, () => '<script>' + scripts.shift() + '</script>')
  .replace(
    '<head>',
    "<head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; worker-src blob:; media-src blob:; connect-src 'none'\"><script>window.studioFiles=" +
      files +
      '</script>',
  )
  .replace('Private session', 'Offline copy')
  .replace('For a full song, separate it first.', 'Use the online Studio to separate a full song.');
process.stdout.write(html);
