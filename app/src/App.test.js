import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the app title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { level: 1, name: /store locator app/i })).toBeInTheDocument();
});
