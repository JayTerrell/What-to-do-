// "Tue 17 Nov", the date format used on the boards.
export const today = () =>
  new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')
