# Petshop UI and UX Specification

## 1. Source of Truth

The primary visual source of truth is:

```text
ui/ui.png
```

When this document and the image appear to differ, preserve the image's visual identity and use this document to define behavior, responsiveness, accessibility, and consistency. Do not redesign an approved section without explicit approval.

## 2. Design Direction

- Personality: cheerful, friendly, warm, trustworthy, and polished
- Style: modern Persian pet-store interface with Bento Grid sections
- Theme: light only for the MVP
- Direction: full RTL
- Audience: Persian-speaking pet owners
- Visual priority: products and pet imagery first, supporting copy second
- Motion: subtle CSS transitions and purposeful state feedback

Avoid a corporate, cold, highly technical, or visually dense appearance.

## 3. Technology and Styling

- React with Next.js App Router
- TypeScript
- Tailwind CSS
- CSS custom properties for design tokens
- Google Material Symbols or another approved Google Fonts icon set
- No additional UI framework without approval

Use semantic components rather than copying long Tailwind class lists throughout the application. Extract repeated variants into reusable components.

## 4. Typography

Recommended Persian font:

- Vazirmatn

Recommended Latin fallback:

- Inter

Fallback stack:

```css
font-family: "Vazirmatn", "Inter", system-ui, sans-serif;
```

Typography requirements:

- Use Persian numerals only if consistently implemented across the entire product.
- Maintain readable line height for Persian copy.
- Avoid very light font weights for body text.
- Use clear hierarchy for page titles, section titles, card titles, prices, metadata, and helper text.
- Product price and primary actions must remain visually prominent.

## 5. Color System

Extract the final brand colors from `ui/ui.png` and define them as semantic CSS variables rather than scattering raw values.

Required semantic tokens:

```text
--color-brand-primary
--color-brand-primary-hover
--color-brand-secondary
--color-accent
--color-page-background
--color-surface
--color-surface-muted
--color-text-primary
--color-text-secondary
--color-border
--color-success
--color-warning
--color-danger
--color-info
--color-focus-ring
```

Rules:

- Do not introduce colors that conflict with the reference image.
- Text and interactive controls must meet WCAG AA contrast.
- Color must not be the only indicator of status or validation.
- Rating stars use a consistent warm accent color.
- Destructive actions use the danger color only when their meaning is destructive.

## 6. Spacing, Shape, and Elevation

- Use a consistent spacing scale based on 4 px increments.
- Use generous whitespace between major sections.
- Cards should use rounded corners consistent with the reference image.
- Product cards must be taller than a compact marketplace tile and provide enough image and content space.
- Use soft borders or restrained shadows; avoid heavy floating effects.
- Interactive cards may lift or change border/shadow slightly on hover.
- Preserve stable card height within the same product grid row.

## 7. Layout and Breakpoints

The approved design begins from desktop, but implementation must be responsive and progressively adapted for smaller screens.

Recommended breakpoints:

| Name | Minimum width | Typical use |
| --- | ---: | --- |
| `sm` | 640 px | Large phones |
| `md` | 768 px | Tablets |
| `lg` | 1024 px | Small laptops |
| `xl` | 1280 px | Desktop |
| `2xl` | 1536 px | Wide desktop |

Recommended content behavior:

- Maximum content width: approximately 1280 to 1440 px, confirmed against the reference.
- Desktop side padding: 32 to 48 px.
- Tablet side padding: 24 px.
- Mobile side padding: 16 px.
- No unintended horizontal scrolling at 320 px viewport width.

## 8. RTL Requirements

- Set document direction to `rtl` and language to `fa`.
- Use logical CSS properties such as `margin-inline`, `padding-inline`, `inset-inline`, and `text-align: start`.
- Mirror directional icons only when their semantic direction changes.
- Keep media controls, numbers, email addresses, URLs, and code fragments readable with isolated LTR direction when needed.
- Breadcrumb and pagination order must feel natural in RTL.
- Drawers and menus should open from the expected RTL side unless the reference explicitly shows otherwise.

## 9. Main Storefront Pages

### 9.1 Header

Follow `ui/ui.png` for exact composition. The header should support:

- Brand mark or store name
- Primary navigation
- Product search access
- Account or sign-in access
- Favorites access when applicable
- Cart with item-count badge
- Responsive mobile menu

Requirements:

- Maintain clear keyboard focus order.
- Provide labels for icon-only controls.
- Keep the cart count legible without causing layout shift.
- Mobile navigation must trap focus while open and close with Escape.

### 9.2 Home Page

Use the approved ordering and visuals from `ui/ui.png`. Expected sections include:

- Header and navigation
- Hero or promotional area
- Pet or category discovery
- Bento Grid promotional/information content
- Featured or popular products
- Service or trust highlights
- FAQ section
- Footer

Do not add large new sections without approval.

### 9.3 Bento Grid

- Each tile must have one clear purpose.
- Use different spans to create visual rhythm without breaking reading order.
- Preserve adequate text contrast over imagery.
- Use consistent internal padding and corner radius.
- Stack tiles into a logical single-column or two-column layout on small screens.
- DOM order must remain meaningful for keyboard and screen-reader users.

### 9.4 Product Grid

Desktop target: four product cards per row when container width permits.

Responsive target:

- Wide desktop: 4 cards
- Tablet and small desktop: 2 or 3 cards based on available width
- Mobile: 1 or 2 cards only when the card remains readable

Do not force four compressed cards into a narrow container.

### 9.5 Product Card

Required information order:

1. Product image
2. Category or secondary metadata when present
3. Product title
4. Rating row with star icon and numeric rating
5. Price
6. Stock or availability state when useful
7. Primary action or add-to-cart affordance

The rating must appear above the price. Use real API data; mock data may use deterministic values during development, not a random value on every render.

Card requirements:

- Taller image area and overall card height than the initial compact wireframe
- Consistent image aspect ratio and `object-fit`
- Two-line title clamp with full accessible name
- Clear hover and focus state
- Disabled or alternate action for unavailable products
- No layout shift when images load
- Favorite action with accessible pressed state

### 9.6 Product Details

Desktop layout may use a two-column gallery and information area. On mobile, stack gallery before product information.

Include:

- Image gallery
- Title, category, rating, price, and stock
- Quantity and add-to-cart action
- Description
- Comments and rating distribution
- Related products

Keep purchase actions visible and unambiguous. A sticky mobile action area is allowed if it does not obscure content.

### 9.7 FAQ

- Place the FAQ illustration on the left side in the desktop RTL layout, matching the approved reference.
- Give the question accordion more horizontal space than the original narrow layout.
- Increase row height and padding for easier reading and interaction.
- Use the project FAQ image at an appropriate responsive size.
- On mobile, stack the image and accordion without shrinking question text.
- Animate opening and closing smoothly while respecting `prefers-reduced-motion`.
- Use native button behavior and expose `aria-expanded` and `aria-controls`.

### 9.8 Footer

Follow the reference for exact content and hierarchy. Ensure:

- Clear navigation groups
- Contact or support information where approved
- Consistent RTL alignment
- Legible contrast
- No fake social or legal links unless intentionally provided

## 10. Authentication Pages

- Use a focused card or split layout consistent with the brand.
- Registration supports mobile, optional username/email, password, confirmation, and consent copy if needed.
- OTP inputs support paste, keyboard navigation, countdown, resend states, and clear errors.
- Password fields provide visibility toggles with accessible labels.
- Do not reveal whether an account exists in recovery flows.
- Preserve entered non-sensitive values after recoverable errors.

## 11. Customer Dashboard

Desktop:

- RTL sidebar navigation
- Page header and content area
- Clear active section

Mobile:

- Replace the fixed sidebar with an accessible drawer or compact navigation.

Sections must provide clear empty states for orders, addresses, favorites, comments, and ratings.

## 12. Administrator Dashboard

- Optimize for information density without abandoning the visual system.
- Use tables on desktop and responsive cards or controlled horizontal scrolling on small screens.
- Keep filtering, search, pagination, and primary create actions easy to find.
- Use status badges with text and icons, not color alone.
- Confirm destructive actions in a dialog that names the affected resource.
- Long forms should be divided into logical sections.
- Image upload must show format, size, progress, preview, reordering, and errors.

## 13. Forms

- Every input has a visible label.
- Required fields are identified in text.
- Field errors appear near the field and are linked with `aria-describedby`.
- Preserve user input after server-side validation errors where safe.
- Disable repeated submission while a mutation is pending.
- Show clear success feedback.
- Use correct input modes and autocomplete attributes.
- Persian mobile-number input may display RTL context while keeping the number itself readable.

## 14. Feedback States

Every asynchronous feature requires:

- Loading state
- Empty state
- Error state
- Success state
- Disabled state where relevant

Use skeletons for stable content layouts. Use spinners for short, localized actions. Toasts may confirm background actions, but critical errors must remain visible near the affected content.

## 15. Motion

Allowed motion:

- Hover and focus transitions
- Accordion expansion
- Menu and dialog entrance/exit
- Small card emphasis
- Loading and success feedback

Guidelines:

- Typical duration: 150 to 300 ms
- Prefer opacity and transform for performance
- Avoid decorative motion that delays tasks
- Respect `prefers-reduced-motion`
- Do not animate large layout shifts unnecessarily

## 16. Accessibility

Target WCAG 2.2 AA for core workflows.

Required practices:

- Semantic landmarks and heading order
- Keyboard-accessible navigation, dialogs, accordions, carousels, and forms
- Visible focus indicator
- Sufficient color contrast
- Descriptive image alternative text; empty alt for decorative images
- Accessible names for icon-only controls
- Correct dialog focus trap and restoration
- Meaningful validation announcements
- Minimum comfortable touch target near 44 by 44 CSS pixels
- Reduced-motion support

## 17. Responsive Acceptance Matrix

Manually inspect at minimum:

- 320 × 568
- 375 × 812
- 430 × 932
- 768 × 1024
- 1024 × 768
- 1280 × 800
- 1440 × 900

Critical storefront and dashboard workflows must remain usable at every size.

## 18. Browser Support

Support current and previous major versions of:

- Chrome
- Edge
- Firefox
- Safari
- Mobile Safari
- Chrome for Android

## 19. Performance Targets

For representative production builds and core public pages:

- Lighthouse Performance: 85 or higher
- Lighthouse Accessibility: 90 or higher
- Lighthouse Best Practices: 90 or higher
- Lighthouse SEO: 90 or higher
- Avoid preventable Cumulative Layout Shift
- Optimize responsive images through Next.js image tooling
- Load fonts efficiently and avoid unnecessary font weights
- Keep client components and third-party scripts limited

## 20. UI Definition of Done

- Matches the approved reference at intended desktop width.
- Is fully usable in RTL.
- Has no overflow or broken composition at target viewports.
- Uses shared tokens and reusable components.
- Includes loading, empty, error, disabled, and success states.
- Meets keyboard and screen-reader requirements for core interactions.
- Uses real or deterministic data without hydration mismatch.
- Passes lint, type checking, component tests, and critical Playwright flows.
