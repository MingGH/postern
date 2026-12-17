const en = {
  nav: {
    skip: 'Skip to content',
    how: 'How it works',
    crypto: 'Cryptography',
    faq: 'FAQ',
    source: 'Source',
    otherProject: '996.ninja',
    privacy: 'Privacy',
    switchLanguage: '中文',
    switchLanguageAria: 'Switch language to Simplified Chinese',
  },
  hero: {
    eyebrow: 'Post-quantum file sealing',
    titleLead: 'Seal it',
    titleRest: 'before it leaves.',
    description:
      'Encrypt any file with post-quantum hybrid cryptography, right in your browser. No uploads. No accounts. No tracking.',
    statLocal: '100% browser-local',
    statHybrid: 'ML-KEM-768 + X25519',
    statOpen: 'Free & open source',
    quickNote: 'Free and open source.',
  },
  tool: {
    eyebrow: 'The sealing desk',
    localBadge: 'Local only',
    tabsLabel: 'Choose file direction',
    encryptTab: 'Encrypt',
    decryptTab: 'Decrypt',
    dropEncryptTitle: 'Drop a file to seal',
    dropDecryptTitle: 'Drop a sealed file to open',
    dropBrowse: 'browse your device',
    dropEncryptHint: 'Any file type. It never leaves this tab.',
    dropDecryptHint: '.age files from Waxwing or the age CLI.',
    dropActive: 'Release to drop it here',
    fileSelected: 'Selected file',
    fileReadyEncrypt: 'Ready to seal',
    fileReadyDecrypt: 'Ready to open',
    removeFile: 'Remove file',
    changeFile: 'Change file',
    largeFileNote: 'Large file — keep this tab open while it works.',
    methodLabel: 'Lock it with',
    unlockMethodLabel: 'Unlock with',
    methodPassphrase: 'Passphrase',
    methodHybrid: 'Hybrid key',
    passphraseLabel: 'Passphrase',
    passphrasePlaceholder: 'Type a strong passphrase',
    showPassphrase: 'Show passphrase',
    hidePassphrase: 'Hide passphrase',
    generatePassphrase: 'Suggest one',
    regeneratePassphrase: 'Generate another',
    passphraseHint: 'Use several random words. It never leaves this tab.',
    passphraseGenerated: 'Generated just now. Copy it to your password manager before sealing.',
    recipientLabel: 'Recipient public key',
    recipientPlaceholder: 'Paste an age1pq1… public key',
    recipientHint: 'Safe to share. Only the matching identity key can open the file.',
    generateKeyPair: 'Generate key pair',
    identityLabel: 'Identity key',
    identityPlaceholder: 'Paste AGE-SECRET-KEY-PQ-1… or import a key file',
    identityHint: 'Secret. It stays in this tab and is never uploaded.',
    importIdentity: 'Import identity file',
    useSessionIdentity: 'Use key from this session',
    decryptModeHint: 'Use the passphrase or identity key that was used to seal this file.',
    encryptAction: 'Encrypt & download',
    decryptAction: 'Decrypt & download',
    encrypting: 'Sealing your file',
    decrypting: 'Opening the seal',
    processingNote: 'Keep this tab open. Everything happens on your device.',
    cancel: 'Cancel',
    cancelHint: 'Cancelling discards this attempt. Nothing has left your device.',
    successEncryptTitle: 'Sealed and downloaded.',
    successEncryptBody:
      'Store the .age file anywhere. Only your passphrase or identity key can open it.',
    successEncryptHybridBody:
      'Store the .age file anywhere. Keep your identity key safe — it is the only way to open it.',
    successDecryptTitle: 'Opened and downloaded.',
    successDecryptBody: 'Your original file is back on your device.',
    successPassphraseReminder:
      'Your passphrase is not stored anywhere. If it is lost, this file cannot be recovered.',
    successKeyReminder:
      'Your identity key is not stored anywhere. Keep the copy you saved safe.',
    successDownloadNote: 'Your download has started. Check your browser’s download folder.',
    downloadAgain: 'Download again',
    startOverEncrypt: 'Seal another file',
    startOverDecrypt: 'Open another file',
    workingOn: 'Working on',
    percent: '{{value}}%',
    fileSizeLabel: '{{size}}',
    safeNote: 'No upload. No account. Nothing leaves this tab.',
    errors: {
      passphraseRequired: 'Enter a passphrase, or let Waxwing suggest one.',
      passphraseTooShort:
        'Use at least 10 characters. A randomly generated passphrase is stronger.',
      recipientRequired: 'Paste a recipient public key.',
      recipientInvalid:
        'That doesn’t look like a hybrid public key. It should start with age1pq1…',
      recipientLegacy:
        'That’s a legacy age1… key, not a post-quantum hybrid key. Generate a fresh key pair in Waxwing.',
      identityRequired: 'Paste your identity key or import an identity key file.',
      identityInvalid:
        'No identity key found. Look for a line starting with AGE-SECRET-KEY-PQ-1…',
      fileRequired: 'Add a file first.',
      decryptFailed:
        'Couldn’t open this file. Check your passphrase or identity key, then try again.',
      invalidFile:
        'This doesn’t look like a valid .age file. Check that it has not been damaged.',
      workFactorTooHigh:
        'This passphrase file asks for an unusually memory-heavy decryption setting, so Waxwing won’t open it. It may be damaged or deliberately crafted. Waxwing accepts work factors up to 18.',
      workerUnavailable:
        'Your browser couldn’t start the local encryption worker. Try a current browser with JavaScript enabled.',
      unknown: 'Something went wrong in this tab. Nothing left your device. Please try again.',
    },
    toasts: {
      autoDecrypt: 'Sealed file detected — switched to Decrypt.',
      copied: 'Copied to clipboard.',
      copyFailed: 'Couldn’t copy automatically. Select the text and copy it manually.',
      oneFile: 'One file at a time — using the first one.',
      identityFileEmpty: 'We couldn’t find an identity key in that file.',
      identityFileLoaded: 'Identity file loaded. Keep it private.',
    },
  },
  keys: {
    eyebrow: 'Your identity key',
    title: 'Save this key. It is the only one.',
    intro:
      'Your hybrid key pair lives only in this browser tab. The public key locks files. The identity key opens them.',
    loading: 'Making your key pair…',
    publicLabel: 'Public key',
    publicHint: 'Safe to share. Give this to anyone who wants to send you a sealed file.',
    secretLabel: 'Identity key',
    secretHint: 'Keep this private. Anyone who has it can open files sealed to you.',
    reveal: 'Reveal identity key',
    hide: 'Hide identity key',
    copy: 'Copy',
    copied: 'Copied',
    copyPublic: 'Copy public key',
    copySecret: 'Copy identity key',
    download: 'Download identity key',
    downloadAgain: 'Download identity file again',
    saveTitle: 'Before you close this window:',
    saveSteps: [
      'Download the identity file and keep a backup.',
      'Store it offline — a password manager or encrypted drive.',
      'Never share it. Share only the public key.',
    ],
    noRecovery:
      'No upload. No backup. No recovery. If you lose this key, nobody can open the files sealed to it — including us.',
    confirm: 'I’ve saved my identity key somewhere safe.',
    useKey: 'Use this public key',
    generateAnother: 'Generate another key pair',
    close: 'Close',
    sessionOnly: 'This key pair lives only in this tab. Reload and it’s gone unless you saved it.',
    savedNote: 'Downloaded. Now store it somewhere safe.',
    generatingAnother: 'Generating another key pair…',
    error: 'Couldn’t generate a key pair. Reload the page and try again.',
  },
  how: {
    eyebrow: 'How it works',
    title: 'Three quiet steps. Zero uploads.',
    description:
      'No account. No install. No file making a round trip through a server. Just your browser doing the math locally.',
    steps: [
      {
        title: 'Drop the file',
        body: 'Your file is read by this tab and nowhere else. There is no upload endpoint for it to call home to.',
      },
      {
        title: 'Choose your lock',
        body: 'A strong passphrase for quick local sealing, or a post-quantum hybrid key for sharing.',
      },
      {
        title: 'Save the sealed copy',
        body: 'Download the .age file. Then keep your passphrase — or your identity key — somewhere safe.',
      },
    ],
    footnote: 'To open a sealed file, switch to Decrypt and drop the .age file — or use the age CLI.',
  },
  security: {
    eyebrow: 'The cryptography',
    title: 'Two locks. One sealed file.',
    description:
      'Public-key mode is hybrid by design: ML-KEM-768, the post-quantum standard, and X25519, a battle-tested classical curve, protect the same file key together. A break in one does not open the door.',
    items: [
      {
        label: 'KEM',
        title: 'ML-KEM-768 + X25519',
        body: 'X-Wing hybrid key encapsulation. Both locks would have to fail — not just one.',
      },
      {
        label: 'Cipher',
        title: 'ChaCha20-Poly1305',
        body: 'Authenticated encryption protects the contents and catches tampering.',
      },
      {
        label: 'Format',
        title: 'age v1',
        body: 'An open, documented format that works with the age CLI and its wider ecosystem.',
      },
      {
        label: 'Passphrase mode',
        title: 'scrypt + AEAD',
        body: 'Symmetric sealing with a strong random passphrase. No public-key exchange required.',
      },
    ],
    note: 'No algorithm is forever. Hybrids, an open format and room to migrate are how you plan for that.',
  },
  safety: {
    eyebrow: 'No recovery desk',
    title: 'We can’t recover what we never see.',
    description:
      'Waxwing has no account, no server and no master key. Your identity key and passphrase never leave this tab. That is the strongest promise we can make — and the one you have to meet halfway.',
    points: [
      'Download your identity key before you rely on it.',
      'Store it offline, away from the files it opens.',
      'Share public keys freely. Never share the identity key.',
    ],
    cta: 'Make a hybrid key pair',
    note: 'There is no reset link. No support ticket. No master key.',
  },
  trust: {
    eyebrow: 'Built in the open',
    title: 'No ads. No analytics. No funny business.',
    description:
      'The house rules are short, and you can check the source. Every promise here is something the architecture backs up.',
    chips: [
      'Fully open source on GitHub',
      'No Google Ads',
      'No Umami tracking',
      'Hosted on Cloudflare Pages',
    ],
    cards: [
      {
        title: 'Fully open source on GitHub',
        body: 'Every line is public under the MIT License. Read it, audit it, fork it, or open an issue.',
        link: 'Browse the source',
      },
      {
        title: 'No Google Ads',
        body: 'No ad tags, no sponsored pixels, no third-party scripts. Nothing to load, nothing to click.',
      },
      {
        title: 'No Umami tracking',
        body: 'Not even “privacy-friendly” analytics. No Umami, no cookies, no telemetry, no counting you.',
      },
      {
        title: 'Hosted on Cloudflare Pages',
        body: 'A static site with no app server and no upload endpoint — one less thing to trust.',
      },
    ],
    footnote:
      'That is the whole stack: your browser, an open file format and a static page. No business model that needs your data.',
  },
  faq: {
    eyebrow: 'Questions, answered plainly',
    title: 'The fine print, minus the fog.',
    description:
      'Everything worth knowing before you drop a file: where it goes, what protects it, and what could go wrong.',
    items: [
      {
        question: 'Does my file get uploaded to a server?',
        answer:
          'No. Waxwing is a static webpage. Encryption runs in a Web Worker inside your browser and the result is produced as a local download. There is no backend endpoint, no account system and no telemetry.',
      },
      {
        question: 'What encryption does Waxwing use?',
        answer:
          'Waxwing writes standard age v1 files. Hybrid public-key mode encapsulates a fresh content key with X-Wing — ML-KEM-768 (NIST FIPS 203) combined with X25519 — then encrypts the file with ChaCha20-Poly1305. Passphrase mode derives its key with scrypt at work factor 2^17 and uses the same authenticated encryption.',
      },
      {
        question: 'Passphrase or hybrid key — which should I choose?',
        answer:
          'For a quick encrypted copy for yourself, a strong random passphrase is the simplest choice; symmetric encryption does not need a quantum-vulnerable key exchange. Use hybrid mode when you want to share a public key, keep a reusable identity, or hedge against future quantum computers with a classical plus post-quantum KEM.',
      },
      {
        question: 'How should I store my identity key or passphrase?',
        answer:
          'Download the identity key file, keep at least one backup somewhere offline — a password manager or encrypted drive — and never put it in the same place as the encrypted files. Waxwing never stores a copy. If you lose your identity key or passphrase, the file cannot be recovered by anyone.',
      },
      {
        question: 'Can the age CLI decrypt Waxwing files?',
        answer:
          'Yes. Waxwing emits standard age v1 files. Use a current age CLI that supports post-quantum hybrid recipients (age 1.3 or newer; 1.4+ recommended) with the matching identity key. Files sealed with a passphrase work with age’s passphrase decryption as well.',
      },
      {
        question: 'What does Waxwing not protect?',
        answer:
          'Waxwing encrypts file contents. It does not hide filenames, file sizes, timestamps, or the fact that you visited this site. It also cannot protect you from a compromised browser, extension or operating system, or from losing your own key. Use a trustworthy device and store keys offline.',
      },
      {
        question: 'Is it really free, open source and tracker-free?',
        answer:
          'Yes. The source is on GitHub under the MIT License. There are no Google Ads, no Umami or other analytics, no accounts and no cookies. The site is a static build hosted on Cloudflare Pages.',
      },
      {
        question: 'Can I use Waxwing offline?',
        answer:
          'After the page has loaded, all sealing and opening happens locally and the network is not needed. The page itself still has to be loaded from somewhere first — a static host such as Cloudflare Pages or your own copy.',
      },
    ],
  },
  footer: {
    title: 'Seal it before it leaves.',
    description:
      'A small, free file-sealing tool that runs entirely in your browser. Open source, no accounts, no uploads.',
    explore: 'Explore',
    trust: 'Trust',
    source: 'Source on GitHub',
    license: 'MIT License',
    builtOn: 'Built on the open age format.',
    rights: '© 2026 Waxwing. Free and open source under the MIT License.',
    noTracking: 'No cookies. No analytics. No accounts.',
    independence: 'Waxwing is an independent project and is not affiliated with the age project.',
    backToTop: 'Back to top',
    cloudflare: 'Hosted on Cloudflare Pages',
  },
  common: {
    close: 'Close',
    dismiss: 'Dismiss',
    copy: 'Copy',
    copied: 'Copied',
    learnMore: 'Learn more',
    readGuide: 'Read how it works',
    githubOpensNewTab: 'Opens GitHub in a new tab',
    externalOpensNewTab: 'Opens in a new tab',
  },
  accessibility: {
    decorative: 'Decorative illustration',
    sealMark: 'Waxwing wax seal mark',
    progressLabel: 'Encryption progress',
    dropzoneHint: 'Dragging and dropping a file works throughout this page.',
    currentLanguage: 'Current language: English',
  },
} as const

export default en
