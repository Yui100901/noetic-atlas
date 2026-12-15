import type { Root, Parents } from 'mdast';

/** Older question packs contain bare List<String> and Option<T>. Keep the
 * original source offsets for citations. Only an inline type argument becomes
 * escaped text. HTML elements, attributes and standalone tags stay disabled. */
export function remarkTypeArguments() {
  return (tree: Root) => {
    function visit(parent: Parents) {
      for (const [index, node] of parent.children.entries()) {
        const previous = parent.children[index - 1];
        if (
          node.type === 'html' &&
          /^<[A-Z][\w$]*>$/.test(node.value) &&
          previous?.type === 'text' &&
          /[A-Z][\w$]*$/.test(previous.value)
        ) {
          parent.children[index] = { type: 'text', value: node.value, position: node.position };
        } else if ('children' in node) visit(node);
      }
    }
    visit(tree);
  };
}
