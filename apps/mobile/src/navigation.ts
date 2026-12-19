export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'chapters' }
  | { readonly name: 'levels'; readonly chapter: number }
  | { readonly name: 'play'; readonly levelId: number }
  | { readonly name: 'settings' }
  | { readonly name: 'shop' };

export type NavAction =
  | { readonly type: 'push'; readonly route: Route }
  | { readonly type: 'replace'; readonly route: Route }
  | { readonly type: 'pop' }
  | { readonly type: 'reset' };

export type NavStack = readonly [Route, ...Route[]];

export const INITIAL_STACK: NavStack = [{ name: 'home' }];

export function navReducer(stack: NavStack, action: NavAction): NavStack {
  switch (action.type) {
    case 'push':
      return [...stack, action.route] as unknown as NavStack;
    case 'replace':
      return [...stack.slice(0, -1), action.route] as unknown as NavStack;
    case 'pop':
      return stack.length > 1 ? (stack.slice(0, -1) as unknown as NavStack) : stack;
    case 'reset':
      return INITIAL_STACK;
  }
}

export function currentRoute(stack: NavStack): Route {
  return stack[stack.length - 1] as Route;
}
