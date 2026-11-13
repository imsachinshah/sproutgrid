/** Styles passed to reddit.submitCustomPost. Colors must be #RRGGBBAA. */
export const POST_STYLES = {
  backgroundColor: '#D6EBBDFF',
  backgroundColorDark: '#1E2A18FF',
  heightPixels: 512,
} as const;

export const POST_STYLE_COLOR = /^#[0-9A-Fa-f]{8}$/;
