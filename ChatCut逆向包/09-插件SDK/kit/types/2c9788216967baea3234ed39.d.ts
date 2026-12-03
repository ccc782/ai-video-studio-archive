/**
 * License for programmatically and manually incorporated
 * documentation aka. `JSDoc` from https://github.com/nodejs/node/tree/master/doc
 *
 * Copyright Node.js contributors. All rights reserved.
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to
 * deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
 * sell copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 * FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
 * IN THE SOFTWARE.
 */

// NOTE: These definitions support Node.js and TypeScript 5.8+.

// Reference required TypeScript libraries:
/// <reference lib="es2020" />
/// <reference lib="esnext.disposable" />
/// <reference lib="esnext.float16" />

// Iterator definitions required for compatibility with TypeScript <5.6:
/// <reference path="./28ec7a9cd3807a808fdcb379.d.ts" />

// Definitions for Node.js modules specific to TypeScript 5.7+:
/// <reference path="./8e4e538703de5e1767ceca49.d.ts" />
/// <reference path="./b74e4fe95e0c2bf4a7709c0a.d.ts" />

// Definitions for Node.js modules that are not specific to any version of TypeScript:
/// <reference path="./4f6076f0c07b7b2e3ab1a9d5.d.ts" />
/// <reference path="./c3636dfe83da22330c58faf3.d.ts" />
/// <reference path="./9973be326f2148527cfa72be.d.ts" />
/// <reference path="./9d26d25fc828e0fe154f01b9.d.ts" />
/// <reference path="./f5a8ca7668482e6db7f9e7b6.d.ts" />
/// <reference path="./de397dd684a183832067dc68.d.ts" />
/// <reference path="./8b228ca33392a0d0edbefb13.d.ts" />
/// <reference path="./ddcb9da378eeb5b90e32ecc2.d.ts" />
/// <reference path="./543fe725cf4f7644d0ac236b.d.ts" />
/// <reference path="./86b610f0a4bb409f7ffb4211.d.ts" />
/// <reference path="./3b1a5bba1f343ab98b41ea2a.d.ts" />
/// <reference path="./683e8729732ab92b6575452a.d.ts" />
/// <reference path="./a29fe3eadc50bf305cd3b50b.d.ts" />
/// <reference path="./42cad64ddbfd36dc43df22a5.d.ts" />
/// <reference path="./66489840c890f7d33237c206.d.ts" />
/// <reference path="./de923490c4c35d9d8a2795f0.d.ts" />
/// <reference path="./7b9523705c948888373e71e3.d.ts" />
/// <reference path="./1d503c209c090fa28984c5b7.d.ts" />
/// <reference path="./09ef279b429ee90d77c80970.d.ts" />
/// <reference path="./8aeb9f73fde521e8f735e859.d.ts" />
/// <reference path="./cb1acb0fc411b928cbba6d47.d.ts" />
/// <reference path="./f74be9331a98e746bbb5e6dc.d.ts" />
/// <reference path="./18f1ac0a72fc18f7fe9f57de.d.ts" />
/// <reference path="./12f62891347ea243ff9cb1b3.d.ts" />
/// <reference path="./a43d72b57f75987cbb9e2412.d.ts" />
/// <reference path="./647769ffccba6331f02b664a.d.ts" />
/// <reference path="./20adb6a3bda4f0ea546ba694.d.ts" />
/// <reference path="./f587e374137f0afa584ceffd.d.ts" />
/// <reference path="./9811ff24d21963716c0a9c43.d.ts" />
/// <reference path="./4665cebe7fd7041a1021891d.d.ts" />
/// <reference path="./b7d701564ae3b7dd91a463b0.d.ts" />
/// <reference path="./6db4d0e5eacdc844841885d0.d.ts" />
/// <reference path="./5efbae6dc69eb85a5c1e033f.d.ts" />
/// <reference path="./779808ed1e5d73a8fb1f52e0.d.ts" />
/// <reference path="./fa199791cb042baecb4645f0.d.ts" />
/// <reference path="./7beea0a12ea7b53778e6594b.d.ts" />
/// <reference path="./afde9919a391a0d15c004230.d.ts" />
/// <reference path="./1641c64bee41aeb36bdabf3f.d.ts" />
/// <reference path="./d96ea6017a0db79b5a3ab603.d.ts" />
/// <reference path="./6b4b493fbb073e48570ccb92.d.ts" />
/// <reference path="./156d3c3a0c38c4d82b9c2a33.d.ts" />
/// <reference path="./8813eedcd03daf952753bda1.d.ts" />
/// <reference path="./86bf1a4f058e6d07f47a978f.d.ts" />
/// <reference path="./432d2088be43ecf59f577241.d.ts" />
/// <reference path="./c0cb807223976ea1e9386228.d.ts" />
/// <reference path="./70d712621a5b8043fe610a47.d.ts" />
/// <reference path="./d43a3ac3465a7235e3567912.d.ts" />
/// <reference path="./ded10e20a9c6d31cccf1d695.d.ts" />
/// <reference path="./7271d059f2ca85a41ce6b5f0.d.ts" />
/// <reference path="./2973783fc08c16a0bba19ef8.d.ts" />
/// <reference path="./3aa316d299a0c0c152ddb504.d.ts" />
/// <reference path="./dc5476e57f4f0bbd7ba4c74b.d.ts" />
/// <reference path="./11de1fa899809fc9920774aa.d.ts" />
/// <reference path="./c3995640f8ff751e0e1d4eda.d.ts" />
/// <reference path="./e5cf7d7266ff276e5ddca76e.d.ts" />
/// <reference path="./1b92680b4b19845274b382c9.d.ts" />
/// <reference path="./973fbffff13dcb12866c46fb.d.ts" />
/// <reference path="./b3ca5d8898bd524f33a8907b.d.ts" />
/// <reference path="./84075dfeb05fa32afcac1421.d.ts" />
/// <reference path="./0a94d8e83d6c8bb4d0109546.d.ts" />
/// <reference path="./1f88704a5462ea7108a69013.d.ts" />
/// <reference path="./3f259f002b7126730c33c793.d.ts" />
