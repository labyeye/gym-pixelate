import { KeyboardTypeOptions, TextInputProps } from 'react-native';

type Rule = Partial<TextInputProps> & { numeric?: 'int' | 'decimal' };

// First matching keyword in a field label decides its keyboard and length limit.
// An explicit prop on the <Input> always wins over these.
const RULES: [RegExp, Rule][] = [
  [/e-?mail/, { keyboardType: 'email-address', autoCapitalize: 'none', maxLength: 100 }],
  [/pin ?code|zip|postal/, { keyboardType: 'number-pad', maxLength: 6, numeric: 'int' }],
  [/aadhaar|aadhar/, { keyboardType: 'number-pad', maxLength: 12, numeric: 'int' }],
  [/\botp\b|\bcode\b.*digit/, { keyboardType: 'number-pad', maxLength: 6, numeric: 'int' }],
  [/biometric/, { keyboardType: 'number-pad', maxLength: 9, numeric: 'int' }],
  [/\bgst/, { autoCapitalize: 'characters', maxLength: 15 }],
  [/\bpan\b/, { autoCapitalize: 'characters', maxLength: 10 }],
  [/ifsc/, { autoCapitalize: 'characters', maxLength: 11 }],
  [/upi/, { autoCapitalize: 'none', maxLength: 60 }],
  [/phone|mobile|whatsapp|contact no/, { keyboardType: 'phone-pad', maxLength: 15 }],
  [/age\b|years|experience|quantity|qty|stock|count|days|sets|reps|capacity|number of|max clients|seats|radius|duration|minutes|sessions|locker number/, { keyboardType: 'number-pad', maxLength: 6, numeric: 'int' }],
  [/percent|%|commission|discount|gst rate|tax/, { keyboardType: 'decimal-pad', maxLength: 6, numeric: 'decimal' }],
  [/weight|height|\bkg\b|\bcm\b|\bbmi\b|fat/, { keyboardType: 'decimal-pad', maxLength: 6, numeric: 'decimal' }],
  [/amount|price|fee|rate|salary|rent|cost|total|balance|paid|₹|rs\b|mrp|deposit|bonus|payout/, { keyboardType: 'decimal-pad', maxLength: 10, numeric: 'decimal' }],
  [/\bname\b|title|city|state|occupation|relation|brand|category/, { maxLength: 80 }],
  [/address/, { maxLength: 250 }],
];

/** Props to merge into a TextInput for a given label; `multiline` fields get a longer limit. */
export function inputRules(label?: string, multiline?: boolean): Rule {
  const l = (label || '').toLowerCase();
  const hit = RULES.find(([re]) => re.test(l));
  const base: Rule = hit ? hit[1] : { maxLength: multiline ? 1000 : 150 };
  return { maxLength: multiline ? 1000 : 150, ...base };
}

const NUMERIC: KeyboardTypeOptions[] = ['number-pad', 'decimal-pad', 'phone-pad'];
/** Strip characters the keyboard type should never contain (pasted text, hardware keyboards). */
export function cleanFor(kt: KeyboardTypeOptions | undefined, v: string) {
  if (kt === 'number-pad') return v.replace(/\D/g, '');
  if (kt === 'decimal-pad') {
    const t = v.replace(/[^\d.]/g, '');
    const i = t.indexOf('.');
    return i < 0 ? t : t.slice(0, i + 1) + t.slice(i + 1).replace(/\./g, '');
  }
  if (kt === 'phone-pad') return v.replace(/[^\d+\s-]/g, '');
  return v;
}
export const isNumericKb = (kt?: KeyboardTypeOptions) =>
  !!kt && NUMERIC.includes(kt);
