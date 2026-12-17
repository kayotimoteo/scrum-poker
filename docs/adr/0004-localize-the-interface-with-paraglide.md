# 0004. Localize the interface with Paraglide

## Decision

Use Paraglide to compile the English and Brazilian Portuguese message catalogs into tree-shakable JavaScript functions with typed interpolation inputs. Use the optional `{-$locale}` path parameter from the [TanStack Router internationalization guide](https://tanstack.com/router/latest/docs/guide/internationalization-i18n). Both catalogs ship with the application, so switching languages requires no translation fetch.

The root loader negotiates a locale from the preference cookie and browser language. TanStack Start serializes that result for hydration. An explicit URL prefix takes precedence, and every Paraglide call receives the active locale explicitly. This keeps concurrent Worker requests isolated and lets React update the document language and metadata on client navigation.

The preference lives in the existing preferences store and is mirrored into an SSR-readable cookie. Existing URLs, room invite links, and the original creation redirect continue to work. Room messages and storage use their existing protocol.

## Alternatives

Handwritten dictionaries would require maintaining our own message compiler and interpolation types. Paraglide's URL rewriting and request middleware are useful when Paraglide owns routing and detection. Optional router parameters and explicit message locale arguments let TanStack Router handle locale navigation and TanStack Start carry the negotiated value through hydration.
