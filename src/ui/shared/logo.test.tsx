import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Logo } from './logo';

describe('Logo', () => {
  it('is decorative: the app bar title next to it already names the extension', () => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(<Logo />);

    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('alt')).toBe('');
  });
});
