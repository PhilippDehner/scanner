// OpenCV.js assigns an undeclared global `Module`, which throws in strict ES modules unless it exists.
// This has to be a separate file so that it runs before the library is evaluated.
(globalThis as { Module?: object }).Module ??= {};

export {};
