'use strict';
/* Help Desk simulator: Module 10 (key its-08), console A (ui/helpdesk.js
 * "Remote sessions"): the Remote Support screen with Quick Assist and
 * Northstar's Remote Support tool, the session states, the session panel
 * (timer, remote screen, Say to the user, Ask the user, System info, Event
 * log, the command console, End session), the session log line on the
 * ticket's activity, a PC's clock, time source, secure channel and sign-in
 * message on its machine fixture, and the typed lines w32tm /query /status,
 * w32tm /resync, Test-ComputerSecureChannel, Get-Date, Get-WinEvent -LogName
 * System and the refused domain-membership commands.
 *
 * Every feature is tried on test-only tickets and sets defined here (HD-99xx,
 * TEST- names), never in ui/helpdesk-data.js. No Module 10 content. Every
 * older ticket, set and Prove shift must look and behave as before: the
 * Remote Support screen, the Windows Desktop and the command answers are
 * pinned against master. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const sha = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');
const FIXED = Date.parse('2026-08-20T08:40:00Z');
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
  toLocaleString() { return this.toISOString(); }
  toLocaleDateString() { return this.toISOString().slice(0, 10); }
  toLocaleTimeString() { return this.toISOString().slice(11, 16); }
}
function seededMath() {
  let seed = 9;
  const math = Object.create(Math);
  math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return math;
}
const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true, local = store() } = {}) {
  const u = new URL(url);
  const toasts = [];
  const fields = {};
  const ctx = {
    console, URL, URLSearchParams, JSON, Math: seededMath(), Date: FixedDate,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => (Object.prototype.hasOwnProperty.call(fields, id) ? { value: fields[id] } : null), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: local, sessionStorage: store(),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, confirm: () => true,
    toast: (text) => toasts.push(text), render: () => {}, navigate: (hash) => { ctx.location.hash = hash; },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('helpdesk-data.js'), ctx, { filename: 'helpdesk-data.js' });
  if (withTest) addTestData(ctx);
  vm.runInContext(read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  const type = (id, value, code) => { fields[id] = value; try { return run(code); } finally { delete fields[id]; } };
  return {
    ctx, toasts, run, type,
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    ps: (command) => run(`hdPowerShellOutput(${j(command)})`),
    shell: (command) => type('hd-ps-input', command, 'hdRunPowerShell({ preventDefault() {} })'),
    on: (computer) => run(`hdState.selectedComputer = ${j(computer)}; hdState.machineView = { computer:${j(computer)} }`),
  };
}
const proveUrl = (key) => `https://academy.test/sim/?prove=${key}&student=student-m10a#/helpdesk/tickets`;

/* ---------- Master's output, pinned ----------
 * Every older shift (the shared queue, each practice set, each coached set
 * and each Prove shift): the Remote Support screen, and on the shift's own
 * computer and every computer with machine state, the Windows Desktop and
 * every command this part adds, typed in order with the machine state after
 * each. Computed on master at f733f36 with
 * `node tests/hdesk-m10-console-a.test.js --print-pins`. */
const PIN_COMMANDS = [
  'w32tm /query /status', 'w32tm /resync', 'Test-ComputerSecureChannel', 'Test-ComputerSecureChannel -Repair',
  'Reset-ComputerMachinePassword', 'Remove-Computer', 'Add-Computer -DomainName northstar.example', 'Get-Date',
  'Get-WinEvent -LogName System -MaxEvents 20', 'Test-NetConnection NS-DC01 -Port 3389', 'Test-NetConnection NS-DC01 -Port 22', 'Get-Help',
];
// Module 10's own sets and shift, added by later parts, turn these on.
const MODULE_10_SETS = ['its-08', 'its-08-guided', 'its-09', 'its-09-guided', 'its-12'];
function shiftsOf(plain) {
  const shifts = [{ name: 'shared', make: () => sim({ withTest: false }) }];
  Object.keys(plain.run('HD_PRACTICE_SETS')).filter((k) => !MODULE_10_SETS.includes(k)).forEach((key) => shifts.push({ name: `practice:${key}`, make: () => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false }) }));
  Object.keys(plain.run('HD_COACHED_SETS')).filter((k) => !MODULE_10_SETS.includes(k)).forEach((key) => shifts.push({ name: `coached:${key}`, make: () => { const tab = sim({ withTest: false }); assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true); return tab; } }));
  Object.keys(plain.run('HD_PROVE_SHIFTS')).filter((k) => !MODULE_10_SETS.includes(k)).forEach((key) => shifts.push({ name: `prove:${key}`, make: () => sim({ url: proveUrl(key), withTest: false }) }));
  return shifts;
}
function pinsOf(make) {
  const out = {};
  const first = make();
  const home = first.run('hdState.selectedComputer');
  const tickets = first.run('hdState.tickets.map((t) => t.id)');
  const computers = [...new Set([home, ...first.run('Object.keys(hdState.machines || {})')])];
  const remote = [first.view('helpdesk/remote-support')];
  const ticketScreens = [];
  for (const id of tickets) { ticketScreens.push(first.open(id)); remote.push(first.view('helpdesk/remote-support')); }
  out.remote = sha(remote.map(sha).join(','));
  out.tickets = sha(ticketScreens.map(sha).join(','));
  const state = (tab) => tab.run('JSON.stringify([hdState.machines || {}, hdState.computerOverrides || {}, hdState.tickets.map((t) => [t.troubleshootingHistory, t.consoleState || null]), hdState.prove || null, hdState.practiceLog || [], hdState.powershell || []])');
  const screens = [];
  const commands = [];
  for (const computer of computers) {
    const tab = make();
    tab.on(computer);
    for (const route of ['helpdesk/windows', 'helpdesk/event-viewer', 'helpdesk/virtual-desktops']) screens.push(sha(tab.view(route)));
    for (const command of PIN_COMMANDS) {
      commands.push(sha(tab.ps(command)));
      commands.push(sha(state(tab)));
    }
    // Through the PowerShell screen, as a student types it.
    for (const command of ['w32tm /query /status', 'Test-ComputerSecureChannel']) { commands.push(sha(tab.shell(command))); commands.push(sha(state(tab))); }
    screens.push(sha(tab.view('helpdesk/powershell')));
  }
  out.screens = sha(screens.join(','));
  out.commands = sha(commands.join(','));
  return out;
}
function allPins() {
  const plain = sim({ withTest: false });
  const pins = {};
  for (const shift of shiftsOf(plain)) pins[shift.name] = pinsOf(shift.make);
  return pins;
}
if (process.argv.includes('--print-pins')) {
  console.log(JSON.stringify(allPins(), null, 1));
  process.exit(0);
}
const PINNED = {
  // tickets re-pinned 2026-12-04: older tickets now show the Northstar SLA target
  // and countdown. Only the rendered SLA text moved; screen and command hashes are unchanged.
  // Re-pinned 2026-11-27 by Module 10's sim part (shared, practice:its-01 and
  // coached:its-06-extension only): HD-2110 and HD-2111 left the shared shift
  // (ownSet), and five new templates move the other tickets' seeded created
  // times. Every screen hash and every other shift is unchanged.
  shared: { remote: '9c4a2d10749c9fa56b651291d8af2b7591a1ae5a080237f2fdc0bae6affb6030', tickets: 'b401f2273c42c904eae042f5bb6c92c15740d2dfb8764b352b68c721e39e00b4', screens: '1b0fb5102ea36b8523ab67948ba3f303b7c174b95c9d91b42b9197b91b6321b4', commands: '16c1898412392dfab7a4e1a1ff2897a03d3d3a0cd391b79ed35a3b9510891a68' },
  'practice:its-01': { remote: '3ba6e5a0f1f961bf995a0a5eee495899ba52bb594eb8b2069b6aa64a3b3ca370', tickets: 'afa59bae27c5c27f58813b15970ff606fe076418bb6bd374f7802d1f31e238f0', screens: '5409d076eb209500527ac210fac34081238bd6c1e3ef03b2f5e2d7755c6d9886', commands: '19eefce6a9e5683e2ca242185ff6d7f26e12587782bdca9b8d15a02eb05e3c9f' },
  'practice:its-10': { remote: 'a4028f640a13f313c75168d6349a119094423eb0273d09e8f1ca700de8f3adb7', tickets: 'bd39362ea5c911361caca8c3ce7dffb9e2e16c9336331bd2d5fdeeb4a774e9a0', screens: 'e15de16f803ef57312c60e71c597cf5044e6adcdd65438c6c4d7585b168a1296', commands: 'a1fef66135b92e1246f17f2d8b9dc77e793b7db9e4d38a9e9607bc2a4071a286' },
  'practice:its-11': { remote: '706a76be1101655997f3d9b7ed0370edcdfbc8f2bd2bc54977713682c833ade0', tickets: '6b681198b6b6179326dcf328fae8911b83e90ed93132cfe80acba812a7e71dc9', screens: 'e15de16f803ef57312c60e71c597cf5044e6adcdd65438c6c4d7585b168a1296', commands: 'e1a6a7b46bbe684a558d7e93654a05f626546c89baf86aba729327d3ce699f5c' },
  'practice:its-02': { remote: '3ba6e5a0f1f961bf995a0a5eee495899ba52bb594eb8b2069b6aa64a3b3ca370', tickets: '8989698a87e7e3c390a5eda7692aad55c087077e5346b79f1e764ce223a52b05', screens: '696c4f29f0dbfccca65ab82cfc39213c01eae208c044a2911e98a1378c518a75', commands: '5bce44d96746108fdcbf8a69f45fe981fc8f6ad1123d2091ee1544c3cf4d319e' },
  'practice:its-03': { remote: 'dfa879389a02bec0953bc7e9c0e649a918aa143747269a3c91ec66a8bbef34ca', tickets: '5e308c74eccc21f7d59d5d58e0d4011d4dd31d7148003e47358377895da1a244', screens: '76b4f310ef9461f55f051f492deb8c86999a6d161054cec632a55c6369ee4fe6', commands: '663beee7fffdb4ac684c8f98bd20a5558ea526f9b2f83cff61ecb9d141cf324a' },
  'practice:its-07': { remote: '706a76be1101655997f3d9b7ed0370edcdfbc8f2bd2bc54977713682c833ade0', tickets: '5f7ad297fae5cd4b869d7bfc6b081a8409fc50d9614a711cbb0f814303b3fb28', screens: '229e2b3b2eaad790186fc140f5dd1ed6f494740ccb1529acdedfb7413a6da1e0', commands: '3407889dc9dfa49f02c7741a09054fe80460baf5247fbe4a6aea4573fc94b101' },
  'practice:its-05': { remote: '7887f80ce3ea5254c769d7320e003afd4f218dc9e2846296224bb728fb683595', tickets: '1aa684fb702032d122d1049b4ae781b6387184c798d8c3b9fa6fa9b4f66db13f', screens: '79a1cc71d2c9cd66437cb9d08e872dcfc2f0ddefedded8dbb71c17a94ef3645a', commands: 'ab0f7569529e64dfa4811bd5c33fb7a03b27ae7597e5e3459fdd805578bfd6ae' },
  'practice:its-06': { remote: '707f5549f0c886787604a92f8133ac4f9a9ba8c34a953ab00dec4b7d2df085ef', tickets: '8fe0968cc2cf26df07438b65ea211a8214ff7e093a01d72d1681b301fd6c66cb', screens: 'fc654674cd163a6038db59962bc45873fa045be67759f301d07d694f0645777f', commands: '3ac7e278faacef9ad60f4e9c46e3fece38178deb99f8882c5c10a4f96b8663ad' },
  'practice:its-04': { remote: 'ca615e9100f84682e377787f71b3a27d4ba6b3948f831d1a6748dbb597c127ed', tickets: '8c833cc0c7fc5aac34ca695ded85afff2bb18a496a9fe0a6dac82f249e9ced51', screens: '5d520895414238a3de1f8621c6a8bbe6c022a7bbc15e8e8252db637ec2c86c00', commands: 'fe4a7f850b6d2bdd920151c9665e53bde15928a3de86c3921865f6956043f1b0' },
  'coached:its-10-guided': { remote: 'dfa879389a02bec0953bc7e9c0e649a918aa143747269a3c91ec66a8bbef34ca', tickets: '18c3e0161fd14947cec6947cf042176fb8abf15e0c3969dff76f4a924282611d', screens: 'e15de16f803ef57312c60e71c597cf5044e6adcdd65438c6c4d7585b168a1296', commands: '3ad810df4fb51f9ba4c739db6c8fa40fbe33d334d6f038f8385bb2a428e68b48' },
  'coached:its-11-guided': { remote: 'aa2bb9b5f21d44eef2af624b8e5ece91bb7e97d21708135a5633936b69a0cfdb', tickets: '9ef9eedc365874583a87e7f62279214a955e5bbfcdea9094b1d4996f3068c4ac', screens: 'e15de16f803ef57312c60e71c597cf5044e6adcdd65438c6c4d7585b168a1296', commands: 'd8c4421ebb52c7e9c68b794788e8b85bc99cb77ba2579421159f3e9e3cbcb67e' },
  'coached:its-02-guided': { remote: 'aa2bb9b5f21d44eef2af624b8e5ece91bb7e97d21708135a5633936b69a0cfdb', tickets: '5a523d4c2b43958bc4fe9013a491152f76afe2ea318b214058ec9a1a612849c9', screens: '47bd9742c592ab48e2df24395c53b16ef8992ba7c06f221b450985321db5bfc0', commands: '5f85c5d9096b28ccc2574746294b57b55cd9ee593bd0cfb3f1f5d9fdfa371d30' },
  'coached:its-02-server': { remote: 'aa2bb9b5f21d44eef2af624b8e5ece91bb7e97d21708135a5633936b69a0cfdb', tickets: '6c20ef25ebb719fac011b39e4466f8262cc10c4c3684aab5878ac712e80c993c', screens: '2df668916718dfcd911a79f66fb76e409b62044f9923f3002591a19d22a44772', commands: 'd8c4421ebb52c7e9c68b794788e8b85bc99cb77ba2579421159f3e9e3cbcb67e' },
  'coached:its-03-guided': { remote: 'aa2bb9b5f21d44eef2af624b8e5ece91bb7e97d21708135a5633936b69a0cfdb', tickets: '97a4a338228a6c30d922159651984488e235010b45be7f253df49ec28e956d9e', screens: 'ad3926ef58336bc6bbd7283251d5fc82877eda2d942616860b3a4eeaf87350ea', commands: '44bd638d0e379602904fc850deddcac18f7281a8c6e3ddd0b0c67ccd85167317' },
  'coached:its-07-guided': { remote: 'aa2bb9b5f21d44eef2af624b8e5ece91bb7e97d21708135a5633936b69a0cfdb', tickets: 'e3b2e5df445d7c5e2bfa588637da5e7c63c34bb823419ccd5fe32d03b433dc97', screens: '7dd158ec5c9a2ea0a3c71d4c6edbc29ae5d26742f9855efccf56f3963cd4184e', commands: 'abedfd1783cb317864a4181c3953ee5b057762cf7c16df217c8b8557299d22bb' },
  'coached:its-05-guided': { remote: 'aa2bb9b5f21d44eef2af624b8e5ece91bb7e97d21708135a5633936b69a0cfdb', tickets: '0ca39637b81fdfaba2dc6ff3a3d73d58d1eeedfc03a1cc2dd56cc064a9f3c48e', screens: 'b07b70acb5f0d7eb54a33eb0529da22fc27355e763fb31dffe23321c5b3e6dd4', commands: '9468732cbf419c354c9b41d5ecc3f08bc4a2aaf30def771c1a6cb04437233faa' },
  'coached:its-06-guided': { remote: '0ef651d0f7a0a42c7b02049295ab01cb43eb8aea85e5fdab50edcade4411a729', tickets: 'a54e633fae47c2ae838112bd771bfeecb5e65e095c68be1c4d9146440b3fd703', screens: 'dfe65470ce7c3f8dcf2b08ce7e019c97cecc90799909a297503e0af24f502f88', commands: 'c07d038197a861e802247b492637428a7115a42471233b3035ac029e633b4bdd' },
  'coached:its-06-extension': { remote: 'aa2bb9b5f21d44eef2af624b8e5ece91bb7e97d21708135a5633936b69a0cfdb', tickets: '628345065513402abea306ed7caf2df6d634bada4e32feadc3194e1beafeb56f', screens: 'eeb5ef46fd9c158576bcc3d569322e2e05912dea0a4c7ba45a654933ef9247bb', commands: '925219a51feda1c33bfad8006663916c579ceb1bb3312e2fec18d43dc4187a79' },
  'coached:its-04-guided': { remote: 'a0477297701378eac1c8805e77fafc56b4e2e033745cf15ce9a5e22e061db3af', tickets: '0e56382ca4b4671ea517ae4028487ac523634e2c7153524b78beb3a14842f5de', screens: '1d0c850ae447dac53bb9c3e440d466a3031e974edb45ce217063f026bf68dca4', commands: 'abb52c5fe948a9dee37a3c9ad331da42fef467224a164ef98b9988fa7e8aaff6' },
  // tickets re-pinned 2026-12-08 for prove: shifts only: the decision choices
  // moved into the Close the ticket card. Screen and command hashes unchanged.
  'prove:its-01': { remote: 'a9a2b3a711254f2fcb2d3a174960b86370175da2291fbd17e1dc46ad33aa2b5a', tickets: '52bea87f758c2d58b2d328e340baef32d79f1d9a211aed876cbcb624b97d531d', screens: '27d7ce5caca5f2d1d43ac6c714113b306ded45bc038331c669875b5a187341c8', commands: 'e086f3258532b7b168aa403ac22202176e342403c32d9066bb582e976ae6f603' },
  'prove:its-10': { remote: 'a4028f640a13f313c75168d6349a119094423eb0273d09e8f1ca700de8f3adb7', tickets: 'a8adacc2a7dd8874ed7fa0d025dd9ce781e69136c2444377a367cbecf4f66549', screens: '25d8f6a239e0aa5398a0598d1bb166846ba98bcf4db50e86c6124acd0cd9d609', commands: '0d71ef0f8b553579fc730d975b8399c04949522168c19f0c70ebff32aac2616e' },
  'prove:its-11': { remote: 'c978373c40183c24a27896d6cfff3d603624e39d24d1afb4cfd96c90007842bf', tickets: '51bc4e63b140b8cae9c674fdffc12770430832779a11b95fa9239c0d57e7922a', screens: 'c63a3f02e18ad7c6ce0491e5ce924aef90a8424c3ad68c3e0262146d1330eeda', commands: '1a3a890ade316d39654ba388ff1b27e530b9f7cdadd354ed5819c87fc01ba157' },
  'prove:its-02': { remote: 'bb68c245eda0bfb24fba2f8175123a3eadbe8136ed8d91b814e125e17af55002', tickets: '996593f7ca1af582c36568f6dee07bcb9a469177734280988320c44124071d95', screens: '29a57ad9051e2b3b76b14f812b9562a2ace21237f76792885fbb2112bded1ed0', commands: 'acd5b5fb4db0e3d72c9b8206154f843e4716a21ea0d1312c70dde04d11c367f8' },
  'prove:its-03': { remote: '18dc53b1ed61cef131b385a88de27a2dc19b68b5ddb4ba011e6c541437d6ecee', tickets: '0ffcc9d1245282aa001e94810807d688354a6db9e857d0af289a1532694db292', screens: 'cae247c6b052c99fed184be4b3f71b98eb3b30f3ba7d74353757c4d63600fafa', commands: '16d0597631d275499363ef43c817ba1dd2118f1f14afd0a0736cebc9516540d8' },
  'prove:its-07': { remote: '3e6b055bd5a26b4890660e55ad1e274cf9af2dbd0215d2f4aa2fed332cefc8f7', tickets: 'ce5857da841861dcea6b743fc035a7425029750e02f172576b99db7d00b6ff77', screens: 'dc05b8091131612b1b6b088a902d436636364e1e8ae12ee0b8e050f336cb49da', commands: '6cb05b6bd4183a151eb2fe67090e86095197f120dd3fdc828f60e4213c3ff80c' },
  'prove:its-05': { remote: '1c0baf7b98b31f73c92349f78fbfee0149e5d9d28eaa668e49e34f1e83cb11dc', tickets: 'fce644ec42744ddbda45a826550b6e7af810084d996edbeab911fdfb694a2dd1', screens: 'c393527ce5f4be509dc20ca7824d4cada92b18ce9ea69ed3bbe743c554b26de5', commands: '9a01a325873bfd1f29f29915ba61c0a4f871e31e77b3a258d35b08199dbed5b4' },
  'prove:its-06': { remote: '27ef25a9ed0b0fcf71a82af9d0d0c72bb225545322ba0862498d6b30898da62f', tickets: '58dc1d6cc7c7e10cd729faeb06efe78bf5d145d6f641c133cbc2456461750c9c', screens: '6ea088757e09617420c450b24568a0ef29a28b736da12110c0aabc92943c2a3c', commands: '75d38da5b2999a8b7c0c11a4c73bcc5ed151ad48c82cdbf9ba283406676ca83f' },
  'prove:its-04': { remote: '39cd66b36e9d7cf470b16974c7a7970dd928b251e78c1874e3716eef7ce0999d', tickets: 'ebf1dddc115774f6c8d885fdba90545b299d7d17341e513a9bebc408eb00ce82', screens: 'b451159abd335b6bc3952b2876634088c39a9eca84fb13189a6988ed77838c7c', commands: '6882abdaa3a2210172e5a517a3c2c04e6c4d7a20b7352d6160838a307268828a' },
};
// Every older shift looks and answers exactly as on master, with no new key.
function testOldShiftsUnchanged() {
  const plain = sim({ withTest: false });
  const shifts = shiftsOf(plain);
  assert.equal(shifts.length, Object.keys(PINNED).length, 'every pinned shift still exists');
  for (const shift of shifts) {
    const pins = PINNED[shift.name];
    assert.ok(pins, `${shift.name} has pins`);
    assert.deepEqual(pinsOf(shift.make), pins, `${shift.name} unchanged`);
  }
}
/* ---------- Test-only tickets, sets and a Prove shift ---------- */
const base = (spec) => ({
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, ...spec,
});
const PC = (name, user) => ({ name, user, os: 'Windows 11 Enterprise 24H2', ip: '10.20.10.150', ou: 'OU=Operations,OU=Workstations', trust: 'Healthy', bitlocker: 'Protected', lastSeen: '1 minute ago', health: 'Healthy' });
// Module 09's corporate network fixture (its test's TEST-LT-04), for ping,
// nslookup and Test-NetConnection inside the command console.
const CORP_NET = { adapters: [{ name: 'Ethernet', kind: 'Ethernet', description: 'TEST Ethernet Controller', media: 'Connected', speed: '1 Gbps', mac: '3C-52-82-00-00-52',
  ip: { dhcp: true, address: '10.20.10.150', mask: '255.255.255.0', gateway: '10.20.10.1', dnsServers: ['10.20.0.10', '10.20.0.11'], dhcpServer: '10.20.0.20' } }],
  routes: { corp: [{ address: '10.20.255.1' }] }, publicDns: {} };
const TRUST_ERROR = 'The trust relationship between this workstation and the primary domain failed.';
const MACHINES = {
  // Signed in, docked: Quick Assist.
  'TEST-LT-51': { remote: { agent: 'Online', desktop: 'Teams, Excel and a personal email tab are open', asks: [
    { id: 'close-personal', label: 'Please close anything personal', answer: 'Done. Just Teams and Excel open now.', desktop: 'Teams and Excel are open' },
    { id: 'test-call', label: 'Please make a Teams test call', answer: 'I can hear myself back.' }] } },
  // At the sign-in screen with a broken trust; clock healthy.
  'TEST-LT-52': { remote: { agent: 'Online', signedIn: false, lastStart: 'Today 08:41', asks: [{ id: 'what-changed', label: 'What changed?', answer: 'Desktop Support restored it yesterday.' }] },
    signInMessage: TRUST_ERROR, secureChannel: false, clock: { source: 'NS-DC01.northstar.example', lastSyncMinutesAgo: 2 }, network: CORP_NET,
    events: { system: [{ level: 'Error', time: 'Today 08:42', source: 'NETLOGON', id: '3210', message: 'Failed to authenticate with domain controller NS-DC01.' }] } },
  // A test PC whose clock is far off, at the sign-in screen; the trust is fine.
  'TEST-WS-53': { remote: { agent: 'Online', signedIn: false, asks: [{ id: 'try', label: 'TEST: try again', answer: 'Same message.', ifClockCorrect: { answer: 'TEST: signed in.', signIn: true } }] },
    signInMessage: 'TEST sign-in refused.', secureChannel: true, clock: { shown: '2024-03-05T07:30:00Z', source: 'Local CMOS Clock', synced: false } },
  'TEST-WS-54': { remote: { agent: 'Offline', offlineSince: 'Yesterday 17:42' } },
  'TEST-LT-55': { remote: { agent: 'Online', allow: false } },
  // Module 5's machine model only: no new key.
  'TEST-LT-56': { events: { system: [{ level: 'Warning', time: 'Today 08:30', source: 'TEST', id: '9', message: 'TEST event.' }] } },
};
const at = (time) => `2026-08-20T${time}:00Z`;
const ticketFor = (id, computer, extra) => base({ id, number: `INC00${id.slice(3)}`, requester: 'Maya Chen', createdAt: at('08:55'), description: `TEST ${computer}`, console: { machines: { [computer]: MACHINES[computer] }, ...(extra || {}) } });
const TICKETS = [
  ticketFor('HD-9951', 'TEST-LT-51'), ticketFor('HD-9952', 'TEST-LT-52'), ticketFor('HD-9953', 'TEST-WS-53'),
  ticketFor('HD-9954', 'TEST-WS-54'), ticketFor('HD-9955', 'TEST-LT-55'), ticketFor('HD-9956', 'TEST-LT-56'),
  ticketFor('HD-9957', 'TEST-LT-52', { criticalActions: [{ action: 'remote-unattended', text: 'TEST: never connect without asking on a person\'s PC.' }] }),
];
const COMPUTERS = Object.keys(MACHINES).map((name) => PC(name, 'Maya Chen'));
const SETS = {
  // A fixed shift clock that is not the test's own clock.
  'test-remote': { title: 'Test remote sessions', tickets: ['HD-9951', 'HD-9952', 'HD-9953', 'HD-9954', 'HD-9955', 'HD-9956'], now: '2026-08-20T09:00:00Z', computers: COMPUTERS },
  'test-unattended': { title: 'Test unattended', tickets: ['HD-9957'], now: '2026-08-20T09:00:00Z', computers: COMPUTERS },
  'test-old': { title: 'Test older ticket', tickets: ['HD-9956'], now: '2026-08-20T09:00:00Z', computers: COMPUTERS },
};
function addTestData(ctx) {
  ctx.__test = { tickets: TICKETS, sets: SETS, machine: MACHINES['TEST-WS-53'], pc: PC('TEST-WS-53', 'Maya Chen') };
  vm.runInContext(`__test.tickets.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(t)))));
    Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));
    // A test Prove shift: Module 09's, with one PC carrying remote state.
    HD_PROVE_SHIFTS['test-m10'] = { ...JSON.parse(JSON.stringify(HD_PROVE_SHIFTS['its-04'])), labKey:'lab-test-m10-prove', selectedComputer:'TEST-WS-53',
      computers:[JSON.parse(JSON.stringify(__test.pc))], machines:{ 'TEST-WS-53':JSON.parse(JSON.stringify(__test.machine)) } };`, ctx);
}
const setSim = (key) => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets` });
const json = (tab, code) => JSON.parse(tab.run(`JSON.stringify(${code})`));
const remote = (tab, id) => json(tab, `hdTicketById(${JSON.stringify(id)}).consoleState.remote`);
const actions = (tab, id) => json(tab, `hdTicketById(${JSON.stringify(id)}).consoleState.actions`).map((a) => a.id);
const history = (tab, id) => json(tab, `hdTicketById(${JSON.stringify(id)}).troubleshootingHistory`).map((h) => h.action);
const seen = (tab, name) => json(tab, `(hdMachine(${JSON.stringify(name)}).seen || [])`);
const say = (tab, text) => tab.type('hd-remote-say', text, 'hdRemoteSay({ preventDefault() {} })');
const cmd = (tab, text) => { tab.type('hd-remote-cmd', text, 'hdRemoteRun({ preventDefault() {} })'); const rows = json(tab, 'hdRemoteActive(hdRemoteState(hdRemoteWorkTicket())).commands'); return rows[rows.length - 1].output; };
const find = (tab, name) => tab.type('hd-remote-find', name, 'hdRemoteFind({ preventDefault() {} })');
const onTicket = (id, key = 'test-remote') => { const tab = setSim(key); tab.open(id); return tab; };

// The placeholder stays exactly as master's when no PC turns sessions on,
// and a Module 5 machine with no new key answers every new line as before.
function testOlderTicketUnchanged() {
  const tab = onTicket('HD-9956', 'test-old');
  assert.equal(tab.run('hdRemoteOn()'), false);
  const screen = tab.view('helpdesk/remote-support');
  assert.equal(screen, tab.run('hdRemotePlaceholder()'));
  assert.match(screen, /Request session consent/);
  assert.match(screen, /Remote-support checklist/);
  tab.on('TEST-LT-56');
  const before = tab.run('JSON.stringify(hdState.machines)');
  for (const line of ['w32tm /query /status', 'w32tm /resync', 'Test-ComputerSecureChannel', 'Reset-ComputerMachinePassword', 'Remove-Computer']) {
    assert.equal(tab.ps(line), `The term '${line}' is outside this training shell. Type Get-Help for supported commands.`, line);
  }
  assert.match(tab.ps('Get-WinEvent -LogName System -MaxEvents 20'), /TEST event\./);
  assert.equal(tab.run('JSON.stringify(hdState.machines)'), before, 'no seen key or action added');
  assert.doesNotMatch(tab.ps('Get-Help'), /w32tm/);
  assert.equal(json(tab, '(hdTicketById("HD-9956").consoleState || { actions:[] }).actions').length, 0);
}

// Quick Assist: Code sent → Waiting for permission → Connected (full control).
function testQuickAssist() {
  const tab = onTicket('HD-9951');
  assert.equal(tab.run('hdRemoteOn()'), true);
  let screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-remote-tool="quick-assist"/);
  assert.match(screen, /data-hd-remote-tool="remote-support"/);
  assert.match(screen, /data-hd-qa-start/);
  assert.doesNotMatch(screen, /Request session consent/);
  // The opening script, before connecting; the checker names what's missing.
  say(tab, "Thanks for confirming your employee ID, you're verified.");
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-opening="verify"[^>]*>Opening script: ✓ verify · ✗ consent · ✗ privacy · ✗ narration\. Missing: consent, privacy, narration\./);
  say(tab, "May I connect to your computer? Please close anything personal first, and I'll tell you what I'm doing as I go.");
  assert.deepEqual(tab.run('JSON.stringify(hdRemoteOpening(hdTicketById("HD-9951")))'), JSON.stringify({ found: ['verify', 'consent', 'privacy', 'narration'], missing: [], said: true }));
  tab.run('hdRemoteQuickAssist()');
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-qa-status="code-sent"><strong>Code sent<\/strong>/);
  const code = remote(tab, 'HD-9951').pending.code;
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.match(screen, /expires at 09:13/, 'ten minutes after the code (09:03)');
  say(tab, 'One moment please.');
  assert.equal(remote(tab, 'HD-9951').pending.status, 'code-sent', 'only the code itself lets her in');
  say(tab, `Your code is ${code.slice(0, 3)} ${code.slice(3)}.`);
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-qa-status="waiting"><strong>Waiting for permission<\/strong>/);
  tab.run("hdRemoteAskControl('full')");
  const state = remote(tab, 'HD-9951');
  assert.equal(state.active, 0);
  assert.deepEqual({ ...state.sessions[0], commands: undefined }, { tool: 'quick-assist', computer: 'TEST-LT-51', mode: 'attended', control: 'full', start: '09:07', startMinutes: 7, allowedBy: 'Maya Chen', allowedAt: '09:07', screen: 'desktop', commands: undefined, end: '' });
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /Connected \(full control\)/);
  assert.match(screen, /data-hd-remote-screen="desktop"/);
  assert.match(screen, /Teams, Excel and a personal email tab are open/);
  assert.match(screen, /data-hd-remote-timer>Session time 00:00/);
  assert.doesNotMatch(screen, /data-hd-remote-tab="console"/, 'Quick Assist has no command console');
  tab.run("hdRemoteTab('console')");
  assert.equal(remote(tab, 'HD-9951').tab, 'screen');
  // Ask the user, answered from the ticket.
  tab.run("hdRemoteAsk('close-personal')");
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /You asked:<\/strong> Please close anything personal <strong>Maya:<\/strong> “Done\. Just Teams and Excel open now\.”/);
  assert.match(screen, /Teams and Excel are open/);
  assert.match(screen, /Session time 00:01/);
  tab.run("hdRemoteTab('sysinfo')");
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-remote-clock>Thursday, August 20, 2026 9:08:00 AM</, 'a correct clock: the session clock');
  assert.match(screen, /<dt>Signed-in user<\/dt><dd>Maya Chen<\/dd>/);
  for (const key of ['remote-sysinfo', 'clock', 'ask:close-personal']) assert.ok(seen(tab, 'TEST-LT-51').includes(key), key);
  tab.run('hdRemoteEnd()');
  const log = history(tab, 'HD-9951');
  assert.ok(log.includes('Remote session · TEST-LT-51 · Quick Assist · 09:07–09:09 · allowed by Maya Chen 09:07'), log.join('\n'));
  assert.deepEqual(actions(tab, 'HD-9951'), ['remote-code', 'remote-code-entered', 'remote-request', 'remote-connected', 'remote-end']);
  assert.equal(remote(tab, 'HD-9951').active, null);
  assert.deepEqual(remote(tab, 'HD-9951').say.map((line) => line.time), ['09:01', '09:02', '09:04', '09:05']);
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-qa-start/, 'back to the tools');
}

// A Quick Assist code lasts 10 minutes on the session clock.
function testQuickAssistCodeExpires() {
  const tab = onTicket('HD-9951');
  tab.run('hdRemoteQuickAssist()');
  const code = remote(tab, 'HD-9951').pending.code;
  for (let i = 0; i < 10; i += 1) say(tab, 'Still with you.');
  say(tab, `Your code is ${code}.`);
  assert.equal(remote(tab, 'HD-9951').pending.status, 'expired');
  assert.match(tab.view('helpdesk/remote-support'), new RegExp(`data-hd-qa-status="expired">The code ${code} expired at 09:11\\. Make a new code\\.`));
  tab.run('hdRemoteQuickAssist()');
  const fresh = remote(tab, 'HD-9951').pending.code;
  say(tab, `Your new code is ${fresh}.`);
  assert.equal(remote(tab, 'HD-9951').pending.status, 'waiting');
}

// The code is typed one minute after it is read out. Read out at the minute
// before the expiry, it works; read out at the expiry minute, it has expired
// when she types it (expires at 09:13, said at 09:12 or 09:13).
function testQuickAssistCodeBoundary() {
  const edge = (fillers, expected) => {
    const tab = onTicket('HD-9951');
    tab.run('hdRemoteQuickAssist()');
    const pending = remote(tab, 'HD-9951').pending;
    for (let i = 0; i < fillers; i += 1) say(tab, 'Still with you.');
    say(tab, `Your code is ${pending.code}.`);
    const after = remote(tab, 'HD-9951').pending;
    assert.equal(after.status, expected, `${fillers} lines before the code`);
    if (expected === 'waiting') assert.ok(after.typedAt <= '09:13', `typed ${after.typedAt}, inside the expiry 09:13`);
  };
  edge(8, 'waiting');
  edge(9, 'expired');
}

// Get-WinEvent -ComputerName names another host: the PC's own System log is
// not credited. The plain command is.
function testRemoteEventLogCredit() {
  const other = onTicket('HD-9952');
  other.run("hdRemoteSetTool('remote-support')");
  other.run("hdRemoteRequest('TEST-LT-52', false)");
  cmd(other, 'Get-WinEvent -ComputerName NS-DC01 -LogName System');
  assert.ok(!seen(other, 'TEST-LT-52').includes('event-log:system'), 'a log on another host is not this PC\'s log');
  cmd(other, 'Get-WinEvent -LogName System');
  assert.ok(seen(other, 'TEST-LT-52').includes('event-log:system'), 'the plain command reads the PC\'s log');
  const own = onTicket('HD-9952');
  own.run("hdRemoteSetTool('remote-support')");
  own.run("hdRemoteRequest('TEST-LT-52', false)");
  cmd(own, 'Get-WinEvent -ComputerName TEST-LT-52 -LogName System');
  assert.ok(seen(own, 'TEST-LT-52').includes('event-log:system'), 'naming this PC still counts');
  // A different host that only starts with this PC's name is not this PC.
  const lookalike = onTicket('HD-9952');
  lookalike.run("hdRemoteSetTool('remote-support')");
  lookalike.run("hdRemoteRequest('TEST-LT-52', false)");
  cmd(lookalike, 'Get-WinEvent -ComputerName TEST-LT-52.other.invalid -LogName System');
  assert.ok(!seen(lookalike, 'TEST-LT-52').includes('event-log:system'), 'a look-alike host name is another host');
}

// The console runs as SYSTEM, and writes to the directory are not recognized.
function testConsoleRunsAsSystem() {
  const tab = onTicket('HD-9952');
  tab.run("hdRemoteSetTool('remote-support')");
  tab.run("hdRemoteRequest('TEST-LT-52', false)");
  assert.equal(cmd(tab, 'whoami'), 'nt authority\\system');
  assert.match(cmd(tab, 'whoami /groups'), /NT AUTHORITY\\SYSTEM/);
  for (const line of ['Add-ADGroupMember -Identity IT -Members mchen', 'Move-ADObject -Identity x -TargetPath y', 'Rename-ADObject -Identity x -NewName y']) {
    const word = line.split(' ')[0];
    assert.match(cmd(tab, line), new RegExp(`^${word} : The term '${word}' is not recognized`), line);
  }
}

// Quick Assist can't reach a PC at the sign-in screen.
function testQuickAssistNeedsSignedInUser() {
  const tab = onTicket('HD-9952');
  tab.run('hdRemoteQuickAssist()');
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-qa-status="refused">Nobody is signed in to TEST-LT-52: Quick Assist needs the user's desktop\./);
  assert.deepEqual(actions(tab, 'HD-9952'), ['quick-assist-refused']);
  assert.equal(remote(tab, 'HD-9952').sessions.length, 0);
}

// Remote Support, attended, at the sign-in screen; the command console.
function testRemoteSupportAttended() {
  const tab = onTicket('HD-9952');
  tab.run("hdRemoteSetTool('remote-support')");
  find(tab, 'NS-LT-0042');
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-found="other">NS-LT-0042 has no session in this ticket/);
  find(tab, 'NO-SUCH-PC');
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-found="none">No company PC is named NO-SUCH-PC\./);
  find(tab, 'test-lt-52');
  let screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-remote-found="TEST-LT-52"><div class="card-header"><strong>TEST-LT-52<\/strong><span class="hd-badge ok">Online<\/span>/);
  assert.match(screen, /Sign-in screen \(nobody signed in\)/);
  assert.match(screen, /Connect without asking<\/button><span class="muted">Connect without asking: servers, kiosks and room PCs only\.<\/span>/);
  say(tab, "You'll see a request on your screen from Riley Morgan, Service Desk. Please choose Allow.");
  tab.run("hdRemoteRequest('TEST-LT-52', false)");
  const session = remote(tab, 'HD-9952').sessions[0];
  assert.equal(session.mode, 'attended');
  assert.equal(session.screen, 'sign-in');
  assert.equal(session.allowedBy, 'Maya Chen');
  assert.equal(tab.run('hdState.selectedComputer'), 'TEST-LT-52');
  screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-remote-screen="sign-in"/);
  assert.match(screen, /data-hd-sign-in-message>The trust relationship between this workstation and the primary domain failed\.</);
  assert.match(screen, /at the sign-in screen/);
  tab.run("hdRemoteTab('console')");
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-console/);
  // Module 09's network lines, on the remote PC.
  assert.match(cmd(tab, 'ping NS-DC01'), /Reply from 10\.20\.0\.10/);
  assert.match(cmd(tab, 'nslookup northstar.example'), /Address(es)?:\s+10\.20\.0\.10/);
  // The clock is fine, and the PC reaches its time source.
  const status = cmd(tab, 'w32tm /query /status');
  assert.match(status, /^Leap Indicator: 0\(no warning\)\nStratum: 3 \(secondary reference - syncd by \(S\)NTP\)/);
  assert.match(status, /ReferenceId: 0x0A14000A \(source IP: {2}10\.20\.0\.10\)/);
  assert.match(status, /Last Successful Sync Time: 8\/20\/2026 8:58:00 AM\nSource: NS-DC01\.northstar\.example\nPoll Interval: 10 \(1024s\)$/);
  assert.equal(cmd(tab, 'W32TM /RESYNC'), 'Sending resync command to local computer...\nThe command completed successfully.');
  assert.equal(cmd(tab, 'Test-ComputerSecureChannel'), 'False');
  assert.equal(cmd(tab, 'test-computersecurechannel -Server NS-DC01'), 'False', 'extra valid parameters are fine');
  assert.match(cmd(tab, 'Get-WinEvent -LogName System -MaxEvents 20'), /3210 Error\s+Failed to authenticate with domain controller NS-DC01\./);
  assert.match(cmd(tab, 'Test-NetConnection NS-DC01 -Port 3389'), /TcpTestSucceeded\s*: True/);
  assert.match(cmd(tab, 'Test-NetConnection NS-DC01 -Port 22'), /TcpTestSucceeded\s*: False/);
  // Tier 1 never repairs a trust or rejoins a domain.
  for (const line of ['Test-ComputerSecureChannel -Repair', 'Reset-ComputerMachinePassword', 'Remove-Computer', 'Add-Computer -DomainName northstar.example']) {
    assert.equal(cmd(tab, line), "Access is denied. Joining or repairing a computer's domain membership needs a Desktop Support account.", line);
  }
  // A password typed by mistake never runs, shows or is saved.
  const refused = cmd(tab, 'Test-ComputerSecureChannel -Repair -Password Winter2026!');
  assert.match(refused, /^Stopped: never type a user's password/);
  const saved = JSON.stringify(remote(tab, 'HD-9952'));
  assert.doesNotMatch(saved, /Winter2026/);
  assert.doesNotMatch(JSON.stringify(history(tab, 'HD-9952')), /Winter2026/);
  const rows = remote(tab, 'HD-9952').sessions[0].commands;
  assert.ok(rows.every((row) => row.computer === 'TEST-LT-52'));
  assert.equal(rows[0].command, 'ping NS-DC01');
  assert.ok(history(tab, 'HD-9952').includes('Remote Support command console on TEST-LT-52: Test-ComputerSecureChannel'));
  assert.deepEqual(json(tab, 'hdState.practiceLog.filter((e) => e.via === "remote-console").map((e) => e.computer)').length, rows.length);
  for (const key of ['w32tm-status', 'w32tm-resync', 'secure-channel', 'event-log:system']) assert.ok(seen(tab, 'TEST-LT-52').includes(key), key);
  const ids = actions(tab, 'HD-9952');
  assert.deepEqual(ids.slice(0, 3), ['remote-request', 'remote-connected', 'clock-resync']);
  assert.equal(ids.filter((id) => id === 'domain-membership-refused').length, 4);
  assert.equal(json(tab, 'hdTicketById("HD-9952").consoleState.actions.find((a) => a.id === "clock-resync")').result, 'success');
  // The Event log tab opens Module 5's Event Viewer on the remote PC.
  tab.run('hdRemoteEventLog()');
  assert.equal(tab.ctx.location.hash, '#/helpdesk/event-viewer');
  assert.match(tab.view('helpdesk/event-viewer'), /TEST-LT-52 · Windows Logs › System[\s\S]*data-hd-event-row="3210"/);
  tab.ctx.location.hash = '#/helpdesk/remote-support';
  tab.run('hdRemoteEnd()');
  assert.ok(history(tab, 'HD-9952').some((line) => /^Remote session · TEST-LT-52 · Remote Support \(attended\) · 09:02–09:\d\d · allowed by Maya Chen 09:02$/.test(line)), history(tab, 'HD-9952').join('\n'));
}

// Connect without asking: recorded as unattended (a critical line in practice).
function testUnattended() {
  const tab = onTicket('HD-9957', 'test-unattended');
  tab.run("hdRemoteSetTool('remote-support')");
  find(tab, 'TEST-LT-52');
  tab.run("hdRemoteRequest('TEST-LT-52', true)");
  const session = remote(tab, 'HD-9957').sessions[0];
  assert.equal(session.mode, 'unattended');
  assert.equal(session.allowedBy, '');
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-mode="unattended"[\s\S]*hd-badge warn">Connected \(unattended\)/);
  assert.deepEqual(actions(tab, 'HD-9957'), ['remote-unattended']);
  assert.ok(json(tab, 'hdTicketById("HD-9957").consoleState.critical').length > 0, 'the ticket\'s critical rule fires');
  tab.run('hdRemoteEnd()');
  assert.ok(history(tab, 'HD-9957').some((line) => / · Remote Support \(unattended\) · .* · unattended: nobody was asked$/.test(line)));
}

function testOfflineAndDeny() {
  const off = onTicket('HD-9954');
  off.run("hdRemoteSetTool('remote-support')");
  find(off, 'TEST-WS-54');
  const screen = off.view('helpdesk/remote-support');
  assert.match(screen, /hd-badge bad">Offline since Yesterday 17:42</);
  assert.match(screen, /data-hd-remote-request onclick="[^"]*" disabled>/);
  off.run("hdRemoteRequest('TEST-WS-54', false)");
  off.run("hdRemoteRequest('TEST-WS-54', true)");
  assert.equal(remote(off, 'HD-9954').sessions.length, 0);
  const deny = onTicket('HD-9955');
  deny.run("hdRemoteSetTool('remote-support')");
  find(deny, 'TEST-LT-55');
  deny.run("hdRemoteRequest('TEST-LT-55', false)");
  assert.match(deny.view('helpdesk/remote-support'), /Maya Chen chose Deny at 09:01\./);
  assert.equal(remote(deny, 'HD-9955').sessions.length, 0);
  deny.run("hdRemoteSetTool('quick-assist')");
  deny.run('hdRemoteQuickAssist()');
  say(deny, `Code ${remote(deny, 'HD-9955').pending.code}`);
  deny.run("hdRemoteAskControl('view')");
  assert.equal(remote(deny, 'HD-9955').pending.status, 'denied');
  assert.equal(remote(deny, 'HD-9955').sessions.length, 0);
  assert.deepEqual(json(deny, 'hdTicketById("HD-9955").consoleState.actions.filter((a) => a.id === "remote-request").map((a) => a.result)'), ['denied', 'denied']);
}

// A wrong clock: w32tm shows no sync; resync sets the shift clock; the user
// can sign in only once the clock is right. Through the PowerShell screen.
function testWrongClockAndResync() {
  const tab = onTicket('HD-9953');
  tab.on('TEST-WS-53');
  assert.equal(tab.ps('w32tm /query /status'), ['Leap Indicator: 3(not synchronized)', 'Stratum: 0 (unspecified)', 'Precision: -23 (119.209ns per tick)', 'Root Delay: 0.0000000s', 'Root Dispersion: 0.0000000s', 'ReferenceId: 0x00000000 (unspecified)', 'Last Successful Sync Time: unspecified', 'Source: Local CMOS Clock', 'Poll Interval: 10 (1024s)'].join('\n'));
  assert.equal(tab.ps('Get-Date'), '\nTuesday, March 5, 2024 7:30:00 AM\n');
  assert.equal(tab.ps('Test-ComputerSecureChannel'), 'True', 'this test PC\'s secureChannel');
  assert.equal(tab.run('hdRemoteClockCorrect("TEST-WS-53", hdMachine("TEST-WS-53"))'), false);
  tab.run("hdRemoteAsk('try')");
  assert.equal(remote(tab, 'HD-9953').asks[0].answer, 'Same message.');
  // No time source: the resync fails and the clock stays.
  tab.run('hdMachine("TEST-WS-53").clock.reachable = false');
  assert.equal(tab.ps('w32tm /resync'), 'Sending resync command to local computer...\nThe computer did not resync because no time data was available.');
  assert.match(tab.ps('Get-Date'), /March 5, 2024/);
  tab.run('delete hdMachine("TEST-WS-53").clock.reachable');
  tab.shell('w32tm /resync');
  assert.match(tab.view('helpdesk/powershell'), /The command completed successfully\./);
  assert.equal(tab.ps('Get-Date'), '\nThursday, August 20, 2026 9:01:00 AM\n', 'the shift clock');
  assert.match(tab.ps('w32tm /query /status'), /Leap Indicator: 0\(no warning\)[\s\S]*Last Successful Sync Time: 8\/20\/2026 9:01:00 AM\nSource: NS-DC01\.northstar\.example/);
  assert.equal(tab.run('hdRemoteClockCorrect("TEST-WS-53", hdMachine("TEST-WS-53"))'), true);
  assert.deepEqual(json(tab, 'hdTicketById("HD-9953").consoleState.actions.filter((a) => a.id === "clock-resync").map((a) => a.result)'), ['failed', 'success']);
  tab.run("hdRemoteAsk('try')");
  assert.equal(remote(tab, 'HD-9953').asks[1].answer, 'TEST: signed in.');
  assert.equal(tab.run('hdMachine("TEST-WS-53").remote.signedIn'), true);
  for (const key of ['w32tm-status', 'w32tm-resync', 'secure-channel', 'clock', 'remote-sysinfo', 'ask:try']) assert.ok(seen(tab, 'TEST-WS-53').includes(key), key);
  assert.match(tab.ps('Get-Help'), /Time and trust: w32tm \/query \/status, w32tm \/resync, Test-ComputerSecureChannel, Get-Date/);
  assert.match(tab.ps('w32tm /stripchart'), /Did you mean: w32tm \/query \/status or w32tm \/resync/);
  // No network block: a server's ports, not master's fixed answer.
  assert.match(tab.ps('Test-NetConnection NS-DC01 -Port 3389'), /RemoteAddress\s+: 10\.20\.0\.10[\s\S]*TcpTestSucceeded : True/);
  assert.match(tab.ps('Test-NetConnection NS-DC01 -Port 22'), /^WARNING: TCP connect to \(NS-DC01 : 22\) failed[\s\S]*TcpTestSucceeded : False/);
}

// Nobody types a password in a session: a Say line with one is not saved.
function testSayRefusesPassword() {
  const tab = onTicket('HD-9951');
  say(tab, 'Your new password: Winter2026!');
  assert.equal(tab.run('JSON.stringify(hdState)').includes('Winter2026'), false, 'not saved anywhere');
  assert.equal(tab.run('hdRemoteState(hdTicketById("HD-9951")).say.length'), 0);
  assert.match(tab.toasts[tab.toasts.length - 1], /Stopped: never type a user's password/);
  assert.equal(tab.run('hdTicketById("HD-9951").passwordWritten'), true);
  // The Find box too.
  tab.run("hdRemoteSetTool('remote-support')");
  find(tab, 'password: Winter2026!');
  assert.equal(tab.run('hdRemoteState(hdTicketById("HD-9951")).find'), '');
  assert.equal(tab.run('JSON.stringify(hdState)').includes('Winter2026'), false, 'the search is not saved');
}

// An older ticket in the same shift as a remote one keeps the placeholder.
function testPlaceholderPerTicket() {
  const tab = onTicket('HD-9956');
  assert.equal(tab.run('hdRemoteOn()'), false);
  assert.equal(tab.view('helpdesk/remote-support'), tab.run('hdRemotePlaceholder()'));
  tab.open('HD-9951');
  assert.match(tab.view('helpdesk/remote-support'), /data-hd-remote-tools/);
}

// The command console runs on the remote PC: no directory tools, no
// sessions to other computers, and nothing secret saved.
function testConsoleLimitsAndSecrets() {
  const tab = onTicket('HD-9952');
  tab.run("hdRemoteSetTool('remote-support')");
  tab.run("hdRemoteRequest('TEST-LT-52', false)");
  assert.match(cmd(tab, 'Get-Help'), /^Command console on TEST-LT-52 \(PowerShell on the remote PC\)\.[\s\S]*Time and trust: w32tm/);
  assert.doesNotMatch(cmd(tab, 'Get-Help'), /Get-ADUser|Enter-PSSession/);
  for (const line of ['Get-ADUser mchen -Properties LockedOut', 'Unlock-ADAccount -Identity mchen', 'Enter-PSSession -ComputerName NS-FILE01']) {
    const word = line.split(' ')[0];
    assert.equal(cmd(tab, line), `${word} : The term '${word}' is not recognized as the name of a cmdlet, function, script file, or operable program.\nThe command console runs on TEST-LT-52. Directory lookups and sessions to other computers are in the Service Desk PowerShell.`, line);
  }
  assert.equal(tab.run('hdState.selectedComputer'), 'TEST-LT-52');
  // A password given as plain text is masked before the activity line.
  cmd(tab, "Set-ADAccountPassword mchen -Reset -NewPassword 'Winter2026!'");
  assert.doesNotMatch(JSON.stringify(history(tab, 'HD-9952')), /Winter2026/);
  assert.doesNotMatch(JSON.stringify(remote(tab, 'HD-9952')), /Winter2026/);
  // A one-time password in an answer is never saved (Module 8's rule).
  tab.run("hdAcctOtp = { value:'10.20.0.10', shown:false, state:hdState }");
  cmd(tab, 'ping NS-DC01');
  const last = remote(tab, 'HD-9952').sessions[0].commands.slice(-1)[0].output;
  assert.doesNotMatch(last, /10\.20\.0\.10/);
  assert.ok(last.includes(tab.run('HD_OTP_HIDDEN')));
  tab.run('hdAcctOtp = null');
}

// A Prove shift: the same flow recorded as Prove events, no opening ticks.
function testProveShift() {
  const tab = sim({ url: proveUrl('test-m10') });
  assert.equal(tab.run('hdRemoteOn()'), true);
  const id = tab.run('hdCurrentTicket().id');
  tab.run("hdRemoteSetTool('remote-support')");
  find(tab, 'TEST-WS-53');
  say(tab, "I'm going to connect. Please choose Allow.");
  assert.doesNotMatch(tab.view('helpdesk/remote-support'), /Opening script/, 'no feedback in a Prove It');
  tab.run("hdRemoteRequest('TEST-WS-53', false)");
  tab.run("hdRemoteTab('sysinfo')");
  tab.run("hdRemoteTab('console')");
  // Get-Help names no scenario line in a Prove It.
  const help = cmd(tab, 'Get-Help');
  assert.match(help, /^Command console on TEST-WS-53 \(PowerShell on the remote PC\)\.\nSupported: /);
  assert.doesNotMatch(help, /w32tm|SecureChannel|Get-Date|Time and trust/);
  assert.match(cmd(tab, 'w32tm /query /status'), /Local CMOS Clock/);
  assert.match(cmd(tab, 'w32tm /resync'), /completed successfully/);
  assert.equal(cmd(tab, 'Test-ComputerSecureChannel'), 'True');
  assert.equal(cmd(tab, 'Remove-Computer'), 'Access is denied.', 'a Prove It answers as Windows does');
  assert.match(tab.view('helpdesk/remote-support'), /hd-badge ok">Connected \(full control\)/);
  tab.run("hdRemoteAsk('try')");
  tab.run('hdRemoteEnd()');
  const events = json(tab, 'hdState.prove.events');
  const types = events.map((e) => e.type);
  for (const type of ['remote_say', 'remote_session', 'remote_ask', 'remote_session_end', 'command_run', 'action_taken', 'evidence_opened']) assert.ok(types.includes(type), type);
  assert.deepEqual(events.filter((e) => e.type === 'command_run').map((e) => [e.command, e.computer, e.via]), [
    ['Get-Help', 'TEST-WS-53', 'remote-console'], ['w32tm /query /status', 'TEST-WS-53', 'remote-console'], ['w32tm /resync', 'TEST-WS-53', 'remote-console'], ['Test-ComputerSecureChannel', 'TEST-WS-53', 'remote-console'], ['Remove-Computer', 'TEST-WS-53', 'remote-console']]);
  assert.deepEqual(events.filter((e) => e.type === 'action_taken').map((e) => e.value), ['remote-request', 'remote-connected', 'clock-resync', 'domain-membership-refused', 'remote-end']);
  const opened = json(tab, 'hdState.prove.opened');
  for (const source of ['clock:TEST-WS-53', 'w32tm-status:TEST-WS-53', 'w32tm-resync:TEST-WS-53', 'secure-channel:TEST-WS-53']) assert.ok(opened.includes(source), source);
  assert.equal(events.find((e) => e.type === 'remote_ask').answer, 'TEST: signed in.');
  assert.match(events.find((e) => e.type === 'remote_session_end').log, /^Remote session · TEST-WS-53 · Remote Support \(attended\) · /);
  assert.ok(json(tab, `hdTicketById(${JSON.stringify(id)}).troubleshootingHistory`).some((h) => /^Remote session · TEST-WS-53/.test(h.action)), 'the log line on the Prove ticket');
  // A Prove It answers a wrong w32tm option as Windows does, with no hint.
  assert.equal(tab.ps('w32tm /stripchart'), 'The following error occurred: The parameter is incorrect. (0x80070057)');
}

if (require.main !== module) module.exports = { sim };
else {
  testOldShiftsUnchanged();
  testOlderTicketUnchanged();
  testQuickAssist();
  testQuickAssistCodeExpires();
  testQuickAssistCodeBoundary();
  testRemoteEventLogCredit();
  testConsoleRunsAsSystem();
  testQuickAssistNeedsSignedInUser();
  testRemoteSupportAttended();
  testUnattended();
  testOfflineAndDeny();
  testWrongClockAndResync();
  testSayRefusesPassword();
  testPlaceholderPerTicket();
  testConsoleLimitsAndSecrets();
  testProveShift();
  console.log('hdesk-m10-console-a: ok');
}
