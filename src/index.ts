import {
  basekit,
  FieldType,
  FieldComponent,
  FieldCode,
} from '@lark-opdev/block-basekit-server-api';

// ──────────────────────────────────────────────
// 1. 域名白名单
// ──────────────────────────────────────────────
basekit.addDomainList([]);

// ──────────────────────────────────────────────
// 2. 类型定义
// ──────────────────────────────────────────────

type MergeMode = 'separator' | 'template' | 'ai';
type SplitMode = 'delimiter' | 'ai' | 'position';
type MainMode = 'merge' | 'split';
type SeparatorType = 'space' | 'comma' | 'newline' | 'custom';
type DelimiterType = 'comma' | 'space' | 'newline' | 'tab' | 'semicolon' | 'custom' | 'auto';

// ──────────────────────────────────────────────
// 3. 合并算法
// ──────────────────────────────────────────────

function getSeparatorChar(type: SeparatorType, custom: string): string {
  switch (type) {
    case 'space': return ' ';
    case 'comma': return '，';
    case 'newline': return '\n';
    case 'custom': return custom || ',';
  }
}

/**
 * 按分隔符合并
 */
function mergeBySeparator(values: string[], sep: string): string {
  return values.filter(v => v.trim().length > 0).join(sep);
}

/**
 * 按模板合并
 * 模板中使用 {1}, {2}, {3}, {4} 引用字段值
 */
function mergeByTemplate(values: string[], template: string): string {
  let result = template || '{1} {2} {3} {4}';
  for (let i = 0; i < values.length; i++) {
    result = result.replace(new RegExp(`\\{${i + 1}\\}`, 'g'), values[i]);
  }
  // 去除未使用的占位符
  result = result.replace(/\{\d+\}/g, '');
  return result;
}

/**
 * AI智能合并
 * 根据内容智能判断合并方式：
 * - 如果全是短文本（姓名类），用空格连接
 * - 如果包含地址类，用空字符串连接
 * - 如果包含数字+单位，用空格连接
 * - 一般情况：用逗号连接
 */
function mergeAI(values: string[]): string {
  const nonEmpty = values.filter(v => v.trim().length > 0);
  if (nonEmpty.length === 0) return '';
  if (nonEmpty.length === 1) return nonEmpty[0];

  // 检测是否含有地址关键词
  const addressKeywords = /省|市|区|县|路|街|镇|乡|村|号|栋|单元/;
  const hasAddress = nonEmpty.some(v => addressKeywords.test(v));

  // 检测是否全为极短文本（姓名、标签类）
  const allShort = nonEmpty.every(v => v.length <= 6);

  // 检测是否含数字单位（规格类）
  const specPattern = /[\d]+[a-zA-Z%℃°只个件套]|mm|cm|kg|g|ml|l|寸|英寸|GB|TB|MB/;
  const hasSpecs = nonEmpty.some(v => specPattern.test(v));

  if (hasAddress) {
    // 地址类：直接拼接
    return nonEmpty.join('');
  }
  if (allShort) {
    // 姓名/标签类：空格连接
    return nonEmpty.join(' ');
  }
  if (hasSpecs) {
    // 规格类：空格连接
    return nonEmpty.join(' ');
  }

  // 默认：逗号连接
  return nonEmpty.join('，');
}

// ──────────────────────────────────────────────
// 4. 拆分算法
// ──────────────────────────────────────────────

function getDelimiterChar(type: DelimiterType, custom: string): RegExp {
  switch (type) {
    case 'comma': return /[,，、]/;
    case 'space': return /[\s]+/;
    case 'newline': return /\n+/;
    case 'tab': return /\t/;
    case 'semicolon': return /[;；]/;
    case 'custom': return new RegExp(custom || ',');
    case 'auto': return /[,，、;；\s\t|/]+/;
  }
}

/**
 * 按分隔符拆分，输出指定段
 * segmentIndex: 0=全部, 1=第1段, 2=第2段...
 */
function splitByDelimiter(text: string, delimiter: RegExp, segmentIndex: number): {
  parts: string[];
  output: string;
  total: number;
} {
  const parts = text.split(delimiter).map(s => s.trim()).filter(s => s.length > 0);

  if (parts.length === 0) {
    return { parts, output: text, total: 0 };
  }

  if (segmentIndex === 0) {
    // 全部列出，编号输出
    const output = parts.map((p, i) => `${i + 1}. ${p}`).join('\n');
    return { parts, output, total: parts.length };
  }

  const idx = segmentIndex - 1;
  if (idx >= 0 && idx < parts.length) {
    return { parts, output: parts[idx], total: parts.length };
  }

  return { parts, output: `（第${segmentIndex}段不存在，共有${parts.length}段）`, total: parts.length };
}

/**
 * AI智能拆分：根据内容自动识别并提取指定部分
 * 自动识别：日期、地址、姓名、手机号、邮箱、金额、数量等
 */
function splitAI(text: string, extractionType: string): {
  output: string;
  detected: string[];
} {
  const result: string[] = [];

  // 识别日期
  const dateMatches = text.match(
    /(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{4}年\d{1,2}月\d{1,2}日?|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/g
  );
  const dates = dateMatches || [];

  // 识别手机号
  const phoneMatches = text.match(
    /(?:86)?1[3-9]\d{9}/g
  );
  const phones = phoneMatches || [];

  // 识别邮箱
  const emailMatches = text.match(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
  );
  const emails = emailMatches || [];

  // 识别金额
  const moneyMatches = text.match(
    /[￥¥$€]?\s*\d+(?:,\d{3})*(?:\.\d{1,2})?\s*(?:元|美元|欧元|港币)?/g
  );
  const monies = (moneyMatches || []).filter(m => /[￥¥$€]/.test(m) || /元|美元|欧元|港币/.test(m));

  // 识别URL
  const urlMatches = text.match(
    /https?:\/\/[^\s,，、;；]+/g
  );
  const urls = urlMatches || [];

  // 识别中文姓名（2-4字）
  const nameMatches = text.match(
    /[一-龥]{2,4}(?=\s|,|，|$|、|;|；|\d)/g
  );
  const names = (nameMatches || []).filter(n =>
    !/省|市|区|县|路|街|公司|有限|集团|股份|先生|女士|经理|总监/.test(n)
  );

  // 识别地址
  const addressPattern = /[一-龥]{2,4}(?:省|市|区|县)[一-龥]{0,10}(?:市|区|县|路|街|镇|乡|村)(?:[一-龥\d]+(?:号|栋|单元|室|层|座))?/;
  const addressMatch = text.match(addressPattern);
  const addresses = addressMatch ? [addressMatch[0]] : [];

  // 按提取类型输出
  switch (extractionType) {
    case 'all':
      if (dates.length > 0) result.push(`📅 日期: ${dates.join(', ')}`);
      if (phones.length > 0) result.push(`📞 电话: ${phones.join(', ')}`);
      if (emails.length > 0) result.push(`✉️ 邮箱: ${emails.join(', ')}`);
      if (urls.length > 0) result.push(`🔗 链接: ${urls.join(', ')}`);
      if (addresses.length > 0) result.push(`📍 地址: ${addresses.join(', ')}`);
      if (names.length > 0) result.push(`👤 姓名: ${names.slice(0, 3).join(', ')}`);
      if (monies.length > 0) result.push(`💰 金额: ${monies.join(', ')}`);
      break;
    case 'phone':
      result.push(...phones);
      break;
    case 'email':
      result.push(...emails);
      break;
    case 'date':
      result.push(...dates);
      break;
    case 'address':
      result.push(...addresses);
      break;
    case 'name':
      result.push(...names.slice(0, 3));
      break;
    case 'money':
      result.push(...monies);
      break;
    case 'url':
      result.push(...urls);
      break;
    default:
      // 综合列出
      if (dates.length > 0) result.push(`📅 日期: ${dates.join(', ')}`);
      if (phones.length > 0) result.push(`📞 电话: ${phones.join(', ')}`);
      if (emails.length > 0) result.push(`✉️ 邮箱: ${emails.join(', ')}`);
      if (addresses.length > 0) result.push(`📍 地址: ${addresses.join(', ')}`);
      if (names.length > 0) result.push(`👤 姓名: ${names.slice(0, 3).join(', ')}`);
      if (monies.length > 0) result.push(`💰 金额: ${monies.join(', ')}`);
      break;
  }

  const output = result.length > 0
    ? result.join('\n')
    : '未识别到结构化信息，请尝试使用"按分隔符拆分"';

  return { output, detected: result };
}

/**
 * 按位置拆分
 * 每段固定长度或按规则分列
 */
function splitByPosition(text: string, positions: number[], segmentIndex: number): {
  output: string;
  parts: string[];
  total: number;
} {
  if (!text || positions.length === 0) {
    return { output: text, parts: [text], total: 1 };
  }

  const parts: string[] = [];
  let start = 0;
  for (const pos of positions) {
    if (start < text.length) {
      parts.push(text.slice(start, Math.min(start + pos, text.length)).trim());
      start += pos;
    }
  }
  if (start < text.length) {
    parts.push(text.slice(start).trim());
  }

  const filtered = parts.filter(p => p.length > 0);

  if (segmentIndex === 0) {
    const output = filtered.map((p, i) => `${i + 1}. ${p}`).join('\n');
    return { output, parts: filtered, total: filtered.length };
  }

  const idx = segmentIndex - 1;
  if (idx >= 0 && idx < filtered.length) {
    return { output: filtered[idx], parts: filtered, total: filtered.length };
  }

  return { output: `（第${segmentIndex}段不存在）`, parts: filtered, total: filtered.length };
}

// ──────────────────────────────────────────────
// 5. 注册字段捷径
// ──────────────────────────────────────────────

basekit.addField({
  i18n: {
    messages: {
      'zh-CN': {
        'field_name': '多列智能合并/拆分',
        'mode': '操作模式',
        'mode_merge': '智能合并',
        'mode_split': '智能拆分',
        // 合并配置
        'merge_field1': '字段1',
        'merge_field2': '字段2（可选）',
        'merge_field3': '字段3（可选）',
        'merge_field4': '字段4（可选）',
        'merge_method': '合并方式',
        'merge_method_separator': '分隔符合并',
        'merge_method_template': '模板合并',
        'merge_method_ai': 'AI智能合并',
        'merge_separator': '连接符',
        'merge_sep_space': '空格',
        'merge_sep_comma': '逗号',
        'merge_sep_newline': '换行',
        'merge_sep_custom': '自定义',
        'merge_template': '合并模板（用 {1} {2} 引用字段）',
        'merge_template_placeholder': '示例: {1} - {2}（{3}）',
        // 拆分配置
        'split_field': '待拆分字段',
        'split_method': '拆分方式',
        'split_method_delimiter': '按分隔符拆分',
        'split_method_ai': 'AI智能拆分',
        'split_method_position': '按位置拆分',
        'split_delimiter': '分隔符类型',
        'split_delimiter_comma': '逗号/顿号',
        'split_delimiter_space': '空格',
        'split_delimiter_newline': '换行',
        'split_delimiter_tab': '制表符',
        'split_delimiter_semicolon': '分号',
        'split_delimiter_custom': '自定义',
        'split_delimiter_auto': '自动检测',
        'split_custom_delimiter': '自定义分隔符',
        'split_segment': '输出第几段',
        'split_segment_all': '全部列出',
        'split_segment_1': '第1段',
        'split_segment_2': '第2段',
        'split_segment_3': '第3段',
        'split_segment_4': '第4段',
        'split_segment_5': '第5段',
        'split_ai_extract': '提取类型',
        'split_ai_all': '全部识别',
        'split_ai_phone': '手机号',
        'split_ai_email': '邮箱',
        'split_ai_date': '日期',
        'split_ai_address': '地址',
        'split_ai_name': '姓名',
        'split_ai_money': '金额',
        'split_ai_url': '链接',
        'split_position_lengths': '每段字符数（逗号分隔）',
        // 提示
        'no_input': '（请先选择字段）',
        'paywall_merge_template': '🔒 模板合并为专业版功能，请升级后使用',
        'paywall_merge_ai': '🔒 AI智能合并为专业版功能，请升级后使用',
        'paywall_split_ai': '🔒 AI智能拆分为专业版功能，请升级后使用',
        'paywall_split_position': '🔒 按位置拆分为专业版功能，请升级后使用',
        'paywall_split_delimiter_custom': '🔒 自定义分隔符为专业版功能，请升级后使用',
        'paywall_split_delimiter_all': '🔒 多段输出为专业版功能，请升级后使用',
        'paywall_split_delimiter_auto': '🔒 自动检测分隔符为专业版功能，请升级后使用',
        'paywall_merge_custom_sep': '🔒 自定义连接符为专业版功能，请升级后使用',
        'pro_upgrade_hint': '💡 升级专业版解锁全部功能 →',
      },
      'en-US': {
        'field_name': 'Smart Merge/Split',
        'mode': 'Operation Mode',
        'mode_merge': 'Smart Merge',
        'mode_split': 'Smart Split',
        'merge_field1': 'Field 1',
        'merge_field2': 'Field 2 (optional)',
        'merge_field3': 'Field 3 (optional)',
        'merge_field4': 'Field 4 (optional)',
        'merge_method': 'Merge Method',
        'merge_method_separator': 'By Separator',
        'merge_method_template': 'By Template',
        'merge_method_ai': 'AI Merge',
        'merge_separator': 'Separator',
        'merge_sep_space': 'Space',
        'merge_sep_comma': 'Comma',
        'merge_sep_newline': 'New Line',
        'merge_sep_custom': 'Custom',
        'merge_template': 'Template (use {1} {2} for fields)',
        'merge_template_placeholder': 'Example: {1} - {2} ({3})',
        'split_field': 'Source Field',
        'split_method': 'Split Method',
        'split_method_delimiter': 'By Delimiter',
        'split_method_ai': 'AI Smart Split',
        'split_method_position': 'By Position',
        'split_delimiter': 'Delimiter Type',
        'split_delimiter_comma': 'Comma',
        'split_delimiter_space': 'Space',
        'split_delimiter_newline': 'New Line',
        'split_delimiter_tab': 'Tab',
        'split_delimiter_semicolon': 'Semicolon',
        'split_delimiter_custom': 'Custom',
        'split_delimiter_auto': 'Auto Detect',
        'split_custom_delimiter': 'Custom Delimiter',
        'split_segment': 'Output Segment',
        'split_segment_all': 'All Segments',
        'split_segment_1': 'Segment 1',
        'split_segment_2': 'Segment 2',
        'split_segment_3': 'Segment 3',
        'split_segment_4': 'Segment 4',
        'split_segment_5': 'Segment 5',
        'split_ai_extract': 'Extraction Type',
        'split_ai_all': 'Detect All',
        'split_ai_phone': 'Phone Number',
        'split_ai_email': 'Email',
        'split_ai_date': 'Date',
        'split_ai_address': 'Address',
        'split_ai_name': 'Name',
        'split_ai_money': 'Money',
        'split_ai_url': 'URL',
        'split_position_lengths': 'Char lengths (comma-separated)',
        'no_input': '(Please select fields)',
        'paywall_merge_template': '🔒 Template merge is a Pro feature. Please upgrade.',
        'paywall_merge_ai': '🔒 AI merge is a Pro feature. Please upgrade.',
        'paywall_split_ai': '🔒 AI smart split is a Pro feature. Please upgrade.',
        'paywall_split_position': '🔒 Position split is a Pro feature. Please upgrade.',
        'paywall_split_delimiter_custom': '🔒 Custom delimiter is a Pro feature. Please upgrade.',
        'paywall_split_delimiter_all': '🔒 Multi-segment output is a Pro feature. Please upgrade.',
        'paywall_split_delimiter_auto': '🔒 Auto-detect delimiter is a Pro feature. Please upgrade.',
        'paywall_merge_custom_sep': '🔒 Custom separator is a Pro feature. Please upgrade.',
        'pro_upgrade_hint': '💡 Upgrade to Pro to unlock all features →',
      },
    },
  },

  formItems: [
    // ── 操作模式 ──
    {
      key: 'mode',
      label: '操作模式',
      component: FieldComponent.SingleSelect,
      props: {
        options: [
          { label: '智能合并', value: 'merge' },
          { label: '智能拆分', value: 'split' },
        ],
      },
      validator: { required: true },
    },
    // ── 合并字段选择 ──
    {
      key: 'mergeField1',
      label: '字段1',
      component: FieldComponent.FieldSelect,
      props: { supportType: [FieldType.Text] },
      validator: { required: true },
    },
    {
      key: 'mergeField2',
      label: '字段2（可选）',
      component: FieldComponent.FieldSelect,
      props: { supportType: [FieldType.Text] },
    },
    {
      key: 'mergeField3',
      label: '字段3（可选）',
      component: FieldComponent.FieldSelect,
      props: { supportType: [FieldType.Text] },
    },
    {
      key: 'mergeField4',
      label: '字段4（可选）',
      component: FieldComponent.FieldSelect,
      props: { supportType: [FieldType.Text] },
    },
    // ── 合并方式 ──
    {
      key: 'mergeMethod',
      label: '合并方式',
      component: FieldComponent.SingleSelect,
      props: {
        options: [
          { label: '分隔符合并', value: 'separator' },
          { label: '模板合并', value: 'template' },
          { label: 'AI智能合并', value: 'ai' },
        ],
      },
      validator: { required: true },
    },
    // ── 连接符选择 ──
    {
      key: 'mergeSeparator',
      label: '连接符',
      component: FieldComponent.SingleSelect,
      props: {
        options: [
          { label: '空格', value: 'space' },
          { label: '逗号', value: 'comma' },
          { label: '换行', value: 'newline' },
          { label: '自定义', value: 'custom' },
        ],
      },
      validator: { required: true },
    },
    // ── 合并模板 ──
    {
      key: 'mergeTemplate',
      label: '合并模板（用 {1} {2} 引用字段）',
      component: FieldComponent.Input,
      props: {
        placeholder: '示例: {1} - {2}（{3}）',
      },
    },
    // ── 拆分字段选择 ──
    {
      key: 'splitField',
      label: '待拆分字段',
      component: FieldComponent.FieldSelect,
      props: { supportType: [FieldType.Text] },
      validator: { required: true },
    },
    // ── 拆分方式 ──
    {
      key: 'splitMethod',
      label: '拆分方式',
      component: FieldComponent.SingleSelect,
      props: {
        options: [
          { label: '按分隔符拆分', value: 'delimiter' },
          { label: 'AI智能拆分', value: 'ai' },
          { label: '按位置拆分', value: 'position' },
        ],
      },
      validator: { required: true },
    },
    // ── 分隔符类型 ──
    {
      key: 'splitDelimiter',
      label: '分隔符类型',
      component: FieldComponent.SingleSelect,
      props: {
        options: [
          { label: '逗号/顿号', value: 'comma' },
          { label: '空格', value: 'space' },
          { label: '换行', value: 'newline' },
          { label: '制表符', value: 'tab' },
          { label: '分号', value: 'semicolon' },
          { label: '自定义', value: 'custom' },
          { label: '自动检测', value: 'auto' },
        ],
      },
      validator: { required: true },
    },
    // ── 自定义分隔符 ──
    {
      key: 'splitCustomDelimiter',
      label: '自定义分隔符',
      component: FieldComponent.Input,
      props: {
        placeholder: '输入分隔符（如: | / -）',
      },
    },
    // ── 输出段选择 ──
    {
      key: 'splitSegment',
      label: '输出第几段',
      component: FieldComponent.SingleSelect,
      props: {
        options: [
          { label: '全部列出', value: '0' },
          { label: '第1段', value: '1' },
          { label: '第2段', value: '2' },
          { label: '第3段', value: '3' },
          { label: '第4段', value: '4' },
          { label: '第5段', value: '5' },
        ],
      },
      validator: { required: true },
    },
    // ── AI提取类型 ──
    {
      key: 'splitAiExtract',
      label: '提取类型',
      component: FieldComponent.SingleSelect,
      props: {
        options: [
          { label: '全部识别', value: 'all' },
          { label: '手机号', value: 'phone' },
          { label: '邮箱', value: 'email' },
          { label: '日期', value: 'date' },
          { label: '地址', value: 'address' },
          { label: '姓名', value: 'name' },
          { label: '金额', value: 'money' },
          { label: '链接', value: 'url' },
        ],
      },
      validator: { required: true },
    },
    // ── 位置拆分配置 ──
    {
      key: 'splitPositionLengths',
      label: '每段字符数（逗号分隔）',
      component: FieldComponent.Input,
      props: {
        placeholder: '示例: 2,3,2 表示第1段2字,第2段3字,第3段2字',
      },
    },
  ],

  resultType: {
    type: FieldType.Text,
  },

  execute: async (formItemParams: Record<string, any>, context) => {
    const log = (msg: string, data?: any) => {
      console.log(JSON.stringify({ msg, data, logID: context.logID }));
    };

    const payEnabled = context.isNeedPayPack === true;
    const isPro = context.hasQuota === true;

    const check = (feature: string): { allowed: boolean; paid: boolean } => {
      if (!payEnabled) return { allowed: true, paid: false };
      const proFeatures: Record<string, boolean> = {
        merge_template: true,
        merge_ai: true,
        merge_custom_sep: true,
        split_ai: true,
        split_position: true,
        split_delimiter_custom: true,
        split_delimiter_all: true,
        split_delimiter_auto: true,
      };
      if (proFeatures[feature] && !isPro) {
        log('付费墙触发', { feature });
        return { allowed: false, paid: true };
      }
      return { allowed: true, paid: true };
    };

    const paywallMsg = (key: string): string => {
      const msgs: Record<string, string> = {
        merge_template: '🔒 模板合并为专业版功能，请升级后使用（免费版支持分隔符合并）',
        merge_ai: '🔒 AI智能合并为专业版功能，请升级后使用（免费版支持分隔符合并）',
        merge_custom_sep: '🔒 自定义连接符为专业版功能，请升级后使用（免费版支持空格/逗号/换行）',
        split_ai: '🔒 AI智能拆分为专业版功能，请升级后使用（免费版支持按分隔符拆分）',
        split_position: '🔒 按位置拆分为专业版功能，请升级后使用（免费版支持按分隔符拆分）',
        split_delimiter_custom: '🔒 自定义分隔符为专业版功能，请升级后使用（免费版支持逗号/空格/换行/制表符/分号）',
        split_delimiter_all: '🔒 多段输出为专业版功能，请升级后使用（免费版仅输出第1段）',
        split_delimiter_auto: '🔒 自动检测分隔符为专业版功能，请升级后使用（请选择具体分隔符类型）',
      };
      return msgs[key] || '🔒 此功能为专业版功能，请升级后使用';
    };

    try {
      const mode: MainMode = formItemParams.mode || 'merge';

      if (mode === 'merge') {
        // ── 合并模式 ──
        const field1 = String(formItemParams.mergeField1 ?? '');
        const field2 = String(formItemParams.mergeField2 ?? '');
        const field3 = String(formItemParams.mergeField3 ?? '');
        const field4 = String(formItemParams.mergeField4 ?? '');
        const mergeMethod: MergeMode = formItemParams.mergeMethod || 'separator';

        const values = [field1, field2, field3, field4];

        if (values.every(v => v.trim().length === 0)) {
          return { code: FieldCode.Success, data: '（请先选择字段）' };
        }

        // 付费检查
        if (mergeMethod === 'template') {
          const c = check('merge_template');
          if (!c.allowed) return { code: FieldCode.FeishuPaidBenefitsExhausted, data: paywallMsg('merge_template') };
        }
        if (mergeMethod === 'ai') {
          const c = check('merge_ai');
          if (!c.allowed) return { code: FieldCode.FeishuPaidBenefitsExhausted, data: paywallMsg('merge_ai') };
        }

        log('执行合并', { method: mergeMethod, fieldCount: values.filter(v => v.trim().length > 0).length });

        let result: string;

        switch (mergeMethod) {
          case 'separator': {
            const sepType: SeparatorType = formItemParams.mergeSeparator || 'space';
            // 自定义连接符是付费功能
            if (sepType === 'custom') {
              const c = check('merge_custom_sep');
              if (!c.allowed) return { code: FieldCode.FeishuPaidBenefitsExhausted, data: paywallMsg('merge_custom_sep') };
            }
            const sep = getSeparatorChar(sepType, '');
            result = mergeBySeparator(values, sep);
            break;
          }
          case 'template': {
            const template = formItemParams.mergeTemplate || '{1} {2} {3} {4}';
            result = mergeByTemplate(values, template);
            break;
          }
          case 'ai': {
            result = mergeAI(values);
            break;
          }
          default:
            result = mergeBySeparator(values, ' ');
        }

        log('合并完成', { resultLength: result.length });
        return {
          code: FieldCode.Success,
          data: result || '（合并结果为空，请检查所选字段）',
        };
      } else {
        // ── 拆分模式 ──
        const sourceValue = String(formItemParams.splitField ?? '');
        const splitMethod: SplitMode = formItemParams.splitMethod || 'delimiter';

        if (!sourceValue.trim()) {
          return { code: FieldCode.Success, data: '（请先选择字段）' };
        }

        // 付费检查
        if (splitMethod === 'ai') {
          const c = check('split_ai');
          if (!c.allowed) return { code: FieldCode.FeishuPaidBenefitsExhausted, data: paywallMsg('split_ai') };
        }
        if (splitMethod === 'position') {
          const c = check('split_position');
          if (!c.allowed) return { code: FieldCode.FeishuPaidBenefitsExhausted, data: paywallMsg('split_position') };
        }

        log('执行拆分', { method: splitMethod, inputLength: sourceValue.length });

        let output: string;

        switch (splitMethod) {
          case 'delimiter': {
            const delimType: DelimiterType = formItemParams.splitDelimiter || 'comma';
            // 自定义分隔符和自动检测是付费功能
            if (delimType === 'custom') {
              const c = check('split_delimiter_custom');
              if (!c.allowed) return { code: FieldCode.FeishuPaidBenefitsExhausted, data: paywallMsg('split_delimiter_custom') };
            }
            if (delimType === 'auto') {
              const c = check('split_delimiter_auto');
              if (!c.allowed) return { code: FieldCode.FeishuPaidBenefitsExhausted, data: paywallMsg('split_delimiter_auto') };
            }
            const customDelim = formItemParams.splitCustomDelimiter || '';
            const delimiter = getDelimiterChar(delimType, customDelim);
            const segmentIndex = parseInt(formItemParams.splitSegment || '1', 10);
            // 多段输出（segmentIndex=0）是付费功能
            if (segmentIndex === 0) {
              const c = check('split_delimiter_all');
              if (!c.allowed) return { code: FieldCode.FeishuPaidBenefitsExhausted, data: paywallMsg('split_delimiter_all') };
            }
            const result = splitByDelimiter(sourceValue, delimiter, segmentIndex);
            output = result.output;
            if (segmentIndex > 0 && result.total > 0) {
              log('按分隔符拆分结果', { totalParts: result.total, currentSegment: segmentIndex });
            }
            break;
          }
          case 'ai': {
            const extractType = formItemParams.splitAiExtract || 'all';
            const result = splitAI(sourceValue, extractType);
            output = result.output;
            log('AI拆分结果', { detectedCount: result.detected.length });
            break;
          }
          case 'position': {
            const lengthsStr = formItemParams.splitPositionLengths || '';
            const positions = lengthsStr
              .split(/[,，、\s]+/)
              .map(s => parseInt(s, 10))
              .filter(n => !isNaN(n) && n > 0);
            const segmentIndex = parseInt(formItemParams.splitSegment || '1', 10);
            const result = splitByPosition(sourceValue, positions, segmentIndex);
            output = result.output;
            break;
          }
          default:
            output = sourceValue;
        }

        return {
          code: FieldCode.Success,
          data: output || '（拆分结果为空）',
        };
      }
    } catch (err: any) {
      log('字段捷径异常', { error: String(err), stack: err?.stack });
      return {
        code: FieldCode.Error,
        data: '执行异常，请检查配置和输入数据',
      };
    }
  },
});

export default basekit;
