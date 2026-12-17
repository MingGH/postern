import type en from './en'

const zh = {
  nav: {
    skip: '跳到正文',
    how: '工作原理',
    crypto: '密码学',
    faq: '常见问题',
    source: '源码',
    otherProject: '996.ninja',
    privacy: '隐私',
    switchLanguage: 'English',
    switchLanguageAria: '切换语言为英文',
  },
  hero: {
    eyebrow: '后量子文件封存',
    titleLead: '封好，',
    titleRest: '再发送。',
    description:
      '就在你的浏览器里，用后量子混合加密封存任意文件。不上传。不注册。无跟踪。',
    statLocal: '100% 浏览器本地完成',
    statHybrid: 'ML-KEM-768 + X25519',
    statOpen: '免费且开源',
    quickNote: '免费且开源。',
  },
  tool: {
    eyebrow: '封存台',
    localBadge: '仅限本地',
    tabsLabel: '选择加密或解密',
    encryptTab: '加密',
    decryptTab: '解密',
    dropEncryptTitle: '把文件拖到这里封存',
    dropDecryptTitle: '把封存文件拖到这里打开',
    dropBrowse: '从设备中选择',
    dropEncryptHint: '支持任意文件类型。文件不会离开这个标签页。',
    dropDecryptHint: 'Waxwing 或 age CLI 生成的 .age 文件。',
    dropActive: '松开即可放到这里',
    fileSelected: '已选文件',
    fileReadyEncrypt: '可以封存',
    fileReadyDecrypt: '可以打开',
    removeFile: '移除文件',
    changeFile: '更换文件',
    largeFileNote: '文件较大——处理期间请保持这个标签页开启。',
    methodLabel: '用什么上锁',
    unlockMethodLabel: '用什么解封',
    methodPassphrase: '口令',
    methodHybrid: '混合密钥',
    passphraseLabel: '口令',
    passphrasePlaceholder: '输入一个强口令',
    showPassphrase: '显示口令',
    hidePassphrase: '隐藏口令',
    generatePassphrase: '帮我生成一个',
    regeneratePassphrase: '再生成一个',
    passphraseHint: '用几个随机词拼成一组口令。它不会离开这个标签页。',
    passphraseGenerated: '刚刚生成。封存前，请先把它复制到你的密码管理器。',
    recipientLabel: '收件人公钥',
    recipientPlaceholder: '粘贴 age1pq1… 开头的公钥',
    recipientHint: '可以放心分享。只有对应的身份密钥能打开文件。',
    generateKeyPair: '生成密钥对',
    identityLabel: '身份密钥',
    identityPlaceholder: '粘贴 AGE-SECRET-KEY-PQ-1… 开头的密钥，或导入密钥文件',
    identityHint: '请务必保密。它只留在这个标签页里，绝不会被上传。',
    importIdentity: '导入身份密钥文件',
    useSessionIdentity: '使用本次会话的密钥',
    decryptModeHint: '请使用封存这份文件时所用的口令或身份密钥。',
    encryptAction: '加密并下载',
    decryptAction: '解密并下载',
    encrypting: '正在封存你的文件',
    decrypting: '正在解封',
    processingNote: '请保持这个标签页开启。所有处理都在你的设备上完成。',
    cancel: '取消',
    cancelHint: '取消会放弃本次操作。没有任何内容离开你的设备。',
    successEncryptTitle: '已封存并下载。',
    successEncryptBody:
      '把 .age 文件存放在哪里都可以。只有你的口令或身份密钥能打开它。',
    successEncryptHybridBody:
      '把 .age 文件存放在哪里都可以。请保管好你的身份密钥——它是打开文件的唯一途径。',
    successDecryptTitle: '已打开并下载。',
    successDecryptBody: '你的原始文件已经回到设备上。',
    successPassphraseReminder:
      '你的口令不会保存在任何地方。一旦遗失，这份文件将无法恢复。',
    successKeyReminder:
      '你的身份密钥不会保存在任何地方。请保管好你已保存的那份副本。',
    successDownloadNote: '下载已经开始。请查看浏览器的下载文件夹。',
    downloadAgain: '重新下载',
    startOverEncrypt: '再封存一个文件',
    startOverDecrypt: '再打开一个文件',
    workingOn: '正在处理',
    percent: '{{value}}%',
    fileSizeLabel: '{{size}}',
    safeNote: '不上传。无需账号。没有任何内容离开这个标签页。',
    errors: {
      passphraseRequired: '请输入口令，或让 Waxwing 为你生成一个。',
      passphraseTooShort:
        '请至少使用 10 个字符。随机生成的口令强度更高。',
      recipientRequired: '请粘贴收件人公钥。',
      recipientInvalid:
        '这看起来不像混合公钥。混合公钥应以 age1pq1… 开头。',
      recipientLegacy:
        '这是旧版 age1… 密钥，不是后量子混合密钥。请在 Waxwing 中生成一对新密钥。',
      identityRequired: '请粘贴你的身份密钥，或导入身份密钥文件。',
      identityInvalid:
        '没有找到身份密钥。请查找以 AGE-SECRET-KEY-PQ-1… 开头的那一行。',
      fileRequired: '请先添加文件。',
      decryptFailed:
        '无法打开这份文件。请检查口令或身份密钥，然后重试。',
      invalidFile:
        '这看起来不是有效的 .age 文件。请检查文件是否已损坏。',
      workFactorTooHigh:
        '这份口令文件要求的解密开销过高（工作因子超过 18），为保护设备，Waxwing 不会打开它。文件可能已损坏或被故意构造。',
      workerUnavailable:
        '你的浏览器无法启动本地加密 Web Worker。请尝试使用已启用 JavaScript 的较新浏览器。',
      unknown: '这个标签页出了点问题。没有任何内容离开你的设备。请重试。',
    },
    toasts: {
      autoDecrypt: '检测到封存文件，已切换到“解密”。',
      copied: '已复制到剪贴板。',
      copyFailed: '无法自动复制。请选中文本后手动复制。',
      oneFile: '一次只能处理一个文件，已选用第一个。',
      identityFileEmpty: '没在这个文件里找到身份密钥。',
      identityFileLoaded: '身份密钥文件已加载。请妥善保密。',
    },
  },
  keys: {
    eyebrow: '你的身份密钥',
    title: '保存好这把密钥。仅此一把。',
    intro:
      '你的混合密钥对只存在于这个浏览器标签页。公钥负责给文件上锁，身份密钥负责打开它们。',
    loading: '正在生成你的密钥对…',
    publicLabel: '公钥',
    publicHint: '可以放心分享。把它交给任何想给你发送封存文件的人。',
    secretLabel: '身份密钥',
    secretHint: '请务必保密。任何人拿到它，都能打开封存给你的文件。',
    reveal: '显示身份密钥',
    hide: '隐藏身份密钥',
    copy: '复制',
    copied: '已复制',
    copyPublic: '复制公钥',
    copySecret: '复制身份密钥',
    download: '下载身份密钥',
    downloadAgain: '再次下载身份密钥文件',
    saveTitle: '关闭这个窗口之前：',
    saveSteps: [
      '下载身份密钥文件，并留好备份。',
      '把它离线保存——密码管理器或加密硬盘都可以。',
      '绝不外传。只分享公钥。',
    ],
    noRecovery:
      '不上传。无备份。无法恢复。一旦弄丢这把密钥，就没人能打开用它封存的文件——包括我们。',
    confirm: '我已把身份密钥保存在安全的地方。',
    useKey: '使用这个公钥',
    generateAnother: '再生成一对密钥',
    close: '关闭',
    sessionOnly: '这对密钥只存在于当前标签页。刷新页面后就会消失，除非你已把它保存下来。',
    savedNote: '已下载。现在请把它存到安全的地方。',
    generatingAnother: '正在生成新的密钥对…',
    error: '无法生成密钥对。请刷新页面后重试。',
  },
  how: {
    eyebrow: '工作原理',
    title: '三步，安安静静。零上传。',
    description:
      '无需账号。无需安装。文件不必绕道服务器走一圈。只是你的浏览器，在本地把这一切算完。',
    steps: [
      {
        title: '拖入文件',
        body: '你的文件只由这个标签页读取，不会去到任何别的地方。这里根本没有可供它“上传”的接口。',
      },
      {
        title: '选一把锁',
        body: '一组强口令，适合快速本地封存；一把后量子混合密钥，适合分享给他人。',
      },
      {
        title: '保存封存副本',
        body: '下载 .age 文件。然后，把口令——或者身份密钥——妥善存到安全的地方。',
      },
    ],
    footnote: '要打开封存文件，请切换到“解密”并拖入 .age 文件——或者改用 age CLI。',
  },
  security: {
    eyebrow: '密码学',
    title: '两把锁。一份封存文件。',
    description:
      '公钥模式在设计上就是混合的：后量子标准 ML-KEM-768 与久经实战检验的经典曲线 X25519 联手，共同守护同一把文件密钥。只攻破其中一把锁，门不会开。',
    items: [
      {
        label: 'KEM',
        title: 'ML-KEM-768 + X25519',
        body: 'X-Wing 混合密钥封装。两把锁必须同时失守——只破一把还不够。',
      },
      {
        label: '加密算法',
        title: 'ChaCha20-Poly1305',
        body: '认证加密既保护文件内容，也能识破篡改。',
      },
      {
        label: '格式',
        title: 'age v1',
        body: '开放且有完整文档的格式，兼容 age CLI 及更广泛的生态。',
      },
      {
        label: '口令模式',
        title: 'scrypt + AEAD',
        body: '用一组强随机口令完成对称封存，无需交换公钥。',
      },
    ],
    note: '没有哪种算法能永远屹立不倒。混合加密、开放格式，以及留足迁移的余地，就是我们为那一天做的准备。',
  },
  safety: {
    eyebrow: '没有“找回”这回事',
    title: '我们从未见过的东西，也无从帮你找回。',
    description:
      'Waxwing 没有账号，没有服务器，也没有主密钥。你的身份密钥和口令永远不会离开这个标签页。这是我们能许下的最重承诺——而另一半，需要你自己守住。',
    points: [
      '在依赖它之前，先下载你的身份密钥。',
      '把它离线保存，并和它要打开的文件分开存放。',
      '公钥可以放心分享。身份密钥，绝不外传。',
    ],
    cta: '生成混合密钥对',
    note: '没有重置链接。没有客服工单。没有主密钥。',
  },
  trust: {
    eyebrow: '公开构建',
    title: '没有广告。没有统计。没有猫腻。',
    description:
      '我们的规矩很短，而且你可以直接查源码。这里的每一条承诺，都有架构作后盾。',
    chips: [
      '在 GitHub 上完全开源',
      '无 Google Ads 广告',
      '无 Umami 追踪',
      '托管于 Cloudflare Pages',
    ],
    cards: [
      {
        title: '在 GitHub 上完全开源',
        body: '每一行代码都以 MIT License 公开。读它、审它、fork 它，或者提一个 issue。',
        link: '浏览源码',
      },
      {
        title: '无 Google Ads 广告',
        body: '没有广告代码，没有推广像素，没有第三方脚本。没有什么要加载，也没有什么可点。',
      },
      {
        title: '无 Umami 追踪',
        body: '连“隐私友好”的统计也不做。没有 Umami，没有 Cookie，没有遥测，也不统计你。',
      },
      {
        title: '托管于 Cloudflare Pages',
        body: '一个静态网站，没有应用服务器，也没有上传接口——需要信任的东西，又少了一样。',
      },
    ],
    footnote:
      '整套技术栈就这些：你的浏览器、一种开放的文件格式，以及一个静态页面。没有任何需要靠你的数据来运转的商业模式。',
  },
  faq: {
    eyebrow: '问题，直白回答',
    title: '把细则讲清，把迷雾拨开。',
    description:
      '在拖入文件之前，值得了解的一切：它去了哪里，是什么在保护它，以及可能出什么问题。',
    items: [
      {
        question: '我的文件会被上传到服务器吗？',
        answer:
          '不会。Waxwing 是一个静态网页。加密在你的浏览器内由 Web Worker 完成，结果直接在本地生成并下载。这里没有后端接口，没有账号系统，也没有遥测。',
      },
      {
        question: 'Waxwing 用的是什么加密？',
        answer:
          'Waxwing 写出的是标准的 age v1 文件。混合公钥模式会用 X-Wing——由 ML-KEM-768（NIST FIPS 203）与 X25519 组合而成——封装一把全新的内容密钥，再用 ChaCha20-Poly1305 加密文件。口令模式则用 scrypt（工作因子 2^17）派生密钥，并使用同样的认证加密。',
      },
      {
        question: '口令还是混合密钥——我该怎么选？',
        answer:
          '如果只是想给自己快速做一份加密副本，强随机口令是最简单的选择；对称加密不涉及可能被量子计算机攻破的密钥交换。如果你想分享公钥、保留一把可复用的身份密钥，或者用“经典 + 后量子”的混合 KEM 为未来的量子计算机留一手，就选混合模式。',
      },
      {
        question: '身份密钥或口令该怎么保存？',
        answer:
          '下载身份密钥文件，至少留一份离线备份——可以放在密码管理器或加密硬盘里——并且不要和加密文件存放在同一处。Waxwing 从不保存副本。一旦丢失身份密钥或口令，任何人都无法恢复这份文件。',
      },
      {
        question: 'age CLI 能解密 Waxwing 生成的文件吗？',
        answer:
          '能。Waxwing 生成的是标准的 age v1 文件。请使用支持后量子混合收件人的较新版本 age CLI（age 1.3 或更高版本；推荐 1.4+），并搭配对应的身份密钥。用口令封存的文件，同样可以用 age 的口令解密功能打开。',
      },
      {
        question: 'Waxwing 保护不了什么？',
        answer:
          'Waxwing 加密的是文件内容，不会隐藏文件名、文件大小、时间戳，也不会隐藏你访问过本站这件事。它同样无法保护你免受被入侵的浏览器、扩展程序或操作系统的影响，也无法阻止你自己弄丢密钥。请使用可信的设备，并把密钥离线保存。',
      },
      {
        question: '它真的免费、开源、无追踪吗？',
        answer:
          '是的。源码以 MIT License 发布在 GitHub 上。没有 Google Ads，没有 Umami 或其他分析工具，没有账号，也没有 Cookie。整个网站是托管在 Cloudflare Pages 上的静态构建。',
      },
      {
        question: 'Waxwing 可以离线使用吗？',
        answer:
          '页面加载完成之后，所有封存与解封都在本地完成，不需要网络。不过页面本身总得先有个来处——可以是 Cloudflare Pages 这样的静态主机，也可以是你自己的副本。',
      },
    ],
  },
  footer: {
    title: '封好，再发送。',
    description:
      '一款小巧、免费的文件封存工具，完全在你的浏览器中运行。开源，无账号，不上传。',
    explore: '探索',
    trust: '信任',
    source: 'GitHub 源码',
    license: 'MIT License',
    builtOn: '基于开放的 age 格式构建。',
    rights: '© 2026 Waxwing。以 MIT 许可证免费开源。',
    noTracking: '没有 Cookie。没有统计。没有账号。',
    independence: 'Waxwing 是独立项目，与 age 项目并无关联。',
    backToTop: '回到顶部',
    cloudflare: '托管于 Cloudflare Pages',
  },
  common: {
    close: '关闭',
    dismiss: '忽略',
    copy: '复制',
    copied: '已复制',
    learnMore: '了解更多',
    readGuide: '了解工作原理',
    githubOpensNewTab: '将在新标签页中打开 GitHub',
    externalOpensNewTab: '将在新标签页中打开',
  },
  accessibility: {
    decorative: '装饰性插图',
    sealMark: 'Waxwing 火漆印章标志',
    progressLabel: '加密进度',
    dropzoneHint: '在本页任意位置都可以拖放文件。',
    currentLanguage: '当前语言：简体中文',
  },
} as const

/**
 * Compile-time parity guard: `Shape` widens en.ts's literal string types while
 * keeping its nested keys, array lengths and value types intact. `zh` must match.
 */
type Shape<T> = T extends string
  ? string
  : T extends readonly unknown[]
    ? { readonly [K in keyof T]: Shape<T[K]> }
    : T extends object
      ? { [K in keyof T]: Shape<T[K]> }
      : never

const _parity: Shape<typeof en> = zh
void _parity

export default zh
