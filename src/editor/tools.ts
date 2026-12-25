// The text tools of the edition editor (priitkustala/ai-news#304, owner corrections of 2026-12-25, OC-2, Decisions rows
// 2281 and 2284): one row of four buttons above a text field, each writing a mark of src/marks.ts into the field.
// Bold wraps the selection in two asterisks, Italic in one, Link brackets it and adds parentheses holding https:// with
// the caret before the closing parenthesis, Bullet list puts a hyphen and a space before each selected line or the
// caret line. With no selection Bold, Italic and Link insert their empty pair with the caret between. Each gives the
// focus back to the field.
import { el } from '../dom.js';

const BULLET = '- ';
const ADDRESS = 'https://';

// The value of area with start to end replaced by text, the caret at caret (an index of the new value), the focus back.
function replace(area: HTMLTextAreaElement, start: number, end: number, text: string, caret: number): void {
  area.value = area.value.slice(0, start) + text + area.value.slice(end);
  area.focus();
  area.setSelectionRange(caret, caret);
}

// A mark around the selection: the caret after it less back characters, or between the pair when nothing is selected.
function pair(before: string, after: string, back = 0): (area: HTMLTextAreaElement) => void {
  return (area) => {
    const { selectionStart: start, selectionEnd: end } = area;
    const selected = area.value.slice(start, end);
    const caret = selected === '' ? start + before.length : start + before.length + selected.length + after.length - back;
    replace(area, start, end, before + selected + after, caret);
  };
}

// A hyphen and a space before each line from the line of the selection start to the selection end.
function bullet(area: HTMLTextAreaElement): void {
  const { selectionStart, selectionEnd, value } = area;
  const start = selectionStart === 0 ? 0 : value.lastIndexOf('\n', selectionStart - 1) + 1;
  const text = value
    .slice(start, selectionEnd)
    .split('\n')
    .map((line) => BULLET + line)
    .join('\n');
  replace(area, start, selectionEnd, text, start + text.length);
}

const TOOLS: [string, string, (area: HTMLTextAreaElement) => void][] = [
  ['Bold', 'editor-tool-bold', pair('**', '**')],
  ['Italic', 'editor-tool-italic', pair('*', '*')],
  ['Bullet list', 'editor-tool-bullet', bullet],
  ['Link', 'editor-tool-link', pair('[', `](${ADDRESS})`, 1)],
];

// The row of tools for one text field.
export function toolbar(area: HTMLTextAreaElement): HTMLElement {
  const buttons = TOOLS.map(([label, testid, write]) => {
    const button = el('button', { type: 'button', class: 'editor-control', 'data-testid': testid }, label);
    button.addEventListener('click', () => write(area));
    return button;
  });
  return el('div', { class: 'editor-row' }, ...buttons);
}
