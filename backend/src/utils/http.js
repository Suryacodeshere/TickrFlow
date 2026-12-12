export function ensure(condition, status, message) {
  if (!condition) throw Object.assign(new Error(message), { status, publicMessage: message });
}
export const route = handler => (req,res,next) => Promise.resolve(handler(req,res)).catch(next);
export const validId = id => Number.isInteger(id) && id > 0 && id <= 2147483647;
