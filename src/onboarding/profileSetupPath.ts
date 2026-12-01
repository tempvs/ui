export const profileSetupPath = "/setup";

export function isProfileSetupReturnPath(path: string | null): path is "/" | typeof profileSetupPath {
  return path === "/" || path === profileSetupPath;
}
