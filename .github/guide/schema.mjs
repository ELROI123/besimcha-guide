const versionPattern = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/

function requireValue(ok, message) {
  if (!ok) throw new Error(message)
}

function exactKeys(value, names) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === names.length && names.every(k => Object.hasOwn(value, k))
}

function publicText(text, limit) {
  requireValue(typeof text === 'string' && text.trim() === text && text.length <= limit &&
    /[א-ת]/u.test(text) && /^[א-ת\u05B0-\u05C7A-Za-z0-9 .,:;!?'"׳״‘’“”()%+…·־–—-]+$/u.test(text) &&
    !/(?:[a-z0-9-]\.[a-z]{2,}|\b(?:www|https?|ftp)\b|[a-z0-9]{18}|(?:\d[\s.()+־–—-]*){7}|[A-Za-z]:|סיסמה\s*:|מפתח\s*:|כתובת\s*:|שם מלא\s*:)/iu.test(text),
    'Use short, public Hebrew text only. Remove markup, links, paths, identifiers and private details.')
}

export function validateManifest(value, expected) {
  requireValue(exactKeys(value, ['build','version','topics']) &&
    Number.isSafeInteger(value.build) && value.build > 14 && value.build <= 2100000000 &&
    typeof value.version === 'string' && versionPattern.test(value.version) &&
    value.build === expected.build && value.version === expected.version,
    'Expected exactly the current Besimcha build, version and topics.')
  requireValue(Array.isArray(value.topics) && value.topics.length >= 1 && value.topics.length <= 25,
    'Provide 1 to 25 public guide topics.')
  for (const topic of value.topics) {
    requireValue(exactKeys(topic, ['title','items']) && Array.isArray(topic.items) &&
      topic.items.length >= 1 && topic.items.length <= 12, 'Each guide topic needs a title and 1 to 12 items.')
    publicText(topic.title, 80)
    for (const item of topic.items) publicText(item, 240)
  }
  requireValue(Buffer.byteLength(JSON.stringify(value)) <= 45000, 'Public guide exceeds 45000 bytes.')
  return value
}
