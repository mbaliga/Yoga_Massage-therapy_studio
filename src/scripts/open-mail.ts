/** Opens the visitor's mail app with a message ready. */
export function openMail(address: string) {
  const a = Object.assign(document.createElement('a'), { href: address, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
}
