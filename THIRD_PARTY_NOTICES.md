# Third-party notices

`download-monitor` (the Antigravity download panel and the `agydl` CLI) is released
under the MIT license, see [LICENSE](LICENSE). It ships the third-party components
listed below. Every component stays under its own license; the copyright notices and
license texts here are reproduced from the packages as they are distributed.

aria2 is **not** bundled. The plugin drives an `aria2c` binary that the user installs
separately, so no aria2 code is redistributed here.

## 1. Bundled into `dist/app.html`

`ui/build.mjs` bundles the panel into a single HTML file with esbuild. Minification
strips the source comments, so the notice for this component is reproduced here.

### @modelcontextprotocol/ext-apps 1.7.5 — MIT

Copyright (c) 2024-2025 Model Context Protocol a Series of LF Projects, LLC.

The upstream project states that it is transitioning from the MIT License to the
Apache License, Version 2.0, and that contributions whose authors have not granted
relicensing consent remain under the MIT License. The code bundled here is used under
the MIT License reproduced below.

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 2. Production dependencies shipped in the plugin ZIP

The ZIP contains `node_modules/` with these packages and their own license files.

### MIT License

Applies to the 87 packages below, each with its own copyright notice:

| Package | Version | Copyright |
| --- | --- | --- |
| `@hono/node-server` | 2.1.11 | Copyright (c) 2022 - present, Yusuke Wada and Hono contributors |
| `@modelcontextprotocol/sdk` | 1.32.2 | Copyright (c) 2024 Anthropic, PBC |
| `accepts` | 2.0.0 | Copyright (c) 2014 Jonathan Ong <me@jongleberry.com><br>Copyright (c) 2015 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `ajv` | 8.20.0 | Copyright (c) 2015-2021 Evgeny Poberezkin |
| `ajv-formats` | 3.0.1 | Copyright (c) 2020 Evgeny Poberezkin |
| `body-parser` | 2.4.0 | Copyright (c) 2014 Jonathan Ong <me@jongleberry.com><br>Copyright (c) 2014-2015 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `bytes` | 3.1.2 | Copyright (c) 2012-2014 TJ Holowaychuk <tj@vision-media.ca><br>Copyright (c) 2015 Jed Watson <jed.watson@me.com> |
| `call-bind-apply-helpers` | 1.0.2 | Copyright (c) 2024 Jordan Harband |
| `call-bound` | 1.0.4 | Copyright (c) 2024 Jordan Harband |
| `content-disposition` | 2.0.1 | Copyright (c) 2014-2017 Douglas Christopher Wilson |
| `content-type` | 2.1.0 | Copyright (c) 2015 Douglas Christopher Wilson |
| `content-type` | 1.0.5 | Copyright (c) 2015 Douglas Christopher Wilson |
| `content-type` | 2.1.0 | Copyright (c) 2015 Douglas Christopher Wilson |
| `content-type` | 2.1.0 | Copyright (c) 2015 Douglas Christopher Wilson |
| `content-type` | 2.1.0 | Copyright (c) 2015 Douglas Christopher Wilson |
| `cookie` | 0.7.2 | Copyright (c) 2012-2014 Roman Shtylman <shtylman@gmail.com><br>Copyright (c) 2015 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `cookie-signature` | 1.2.2 | Copyright (c) 2012–2024 LearnBoost <tj@learnboost.com> and other contributors; |
| `cors` | 2.8.6 | Copyright (c) 2013 Troy Goode <troygoode@gmail.com> |
| `cross-spawn` | 7.1.2 | Copyright (c) 2018 Made With MOXY Lda <hello@moxy.studio> |
| `debug` | 4.4.3 | Copyright (c) 2014-2017 TJ Holowaychuk <tj@vision-media.ca><br>Copyright (c) 2018-2021 Josh Junon |
| `depd` | 2.0.0 | Copyright (c) 2014-2018 Douglas Christopher Wilson |
| `dunder-proto` | 1.0.1 | Copyright (c) 2024 ECMAScript Shims |
| `ee-first` | 1.1.1 | Copyright (c) 2014 Jonathan Ong me@jongleberry.com |
| `encodeurl` | 2.0.3 | Copyright (c) 2016 Douglas Christopher Wilson |
| `es-define-property` | 1.0.1 | Copyright (c) 2024 Jordan Harband |
| `es-errors` | 1.3.0 | Copyright (c) 2024 Jordan Harband |
| `es-object-atoms` | 1.1.2 | Copyright (c) 2024 Jordan Harband |
| `escape-html` | 1.0.3 | Copyright (c) 2012-2013 TJ Holowaychuk<br>Copyright (c) 2015 Andreas Lubbe<br>Copyright (c) 2015 Tiancheng "Timothy" Gu |
| `etag` | 1.8.1 | Copyright (c) 2014-2016 Douglas Christopher Wilson |
| `eventsource` | 3.0.7 | Copyright (c) EventSource GitHub organisation |
| `eventsource-parser` | 3.1.1 | Copyright (c) 2026 Espen Hovlandsdal <espen@hovlandsdal.com> |
| `express` | 5.3.0 | Copyright (c) 2009-2014 TJ Holowaychuk <tj@vision-media.ca><br>Copyright (c) 2013-2014 Roman Shtylman <shtylman+expressjs@gmail.com><br>Copyright (c) 2014-2015 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `express-rate-limit` | 8.7.5 | Copyright 2023 Nathan Friedly, Vedant K |
| `fast-deep-equal` | 3.1.3 | Copyright (c) 2017 Evgeny Poberezkin |
| `finalhandler` | 2.1.1 | Copyright (c) 2014-2022 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `forwarded` | 0.2.0 | Copyright (c) 2014-2017 Douglas Christopher Wilson |
| `fresh` | 2.0.0 | Copyright (c) 2012 TJ Holowaychuk <tj@vision-media.ca><br>Copyright (c) 2016-2017 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `function-bind` | 1.1.2 | Copyright (c) 2013 Raynos. |
| `get-intrinsic` | 1.3.0 | Copyright (c) 2020 Jordan Harband |
| `get-proto` | 1.0.1 | Copyright (c) 2025 Jordan Harband |
| `gopd` | 1.2.0 | Copyright (c) 2022 Jordan Harband |
| `has-symbols` | 1.1.0 | Copyright (c) 2016 Jordan Harband |
| `hasown` | 2.0.4 | Copyright (c) Jordan Harband and contributors |
| `hono` | 4.13.23 | Copyright (c) 2021 - present, Yusuke Wada and Hono contributors |
| `http-errors` | 2.0.1 | Copyright (c) 2014 Jonathan Ong me@jongleberry.com<br>Copyright (c) 2016 Douglas Christopher Wilson doug@somethingdoug.com |
| `iconv-lite` | 0.7.3 | Copyright (c) 2011 Alexander Shtuchkin |
| `ip-address` | 10.7.7 | Copyright (C) 2011 by Beau Gunderson |
| `ipaddr.js` | 1.9.1 | Copyright (C) 2011-2017 whitequark <whitequark@whitequark.org> |
| `is-promise` | 4.0.0 | Copyright (c) 2014 Forbes Lindesay |
| `jose` | 6.3.0 | Copyright (c) 2018 Filip Skokan |
| `json-schema-traverse` | 1.0.0 | Copyright (c) 2017 Evgeny Poberezkin |
| `math-intrinsics` | 1.1.0 | Copyright (c) 2024 ECMAScript Shims |
| `media-typer` | 1.1.1 | Copyright (c) 2014-2017 Douglas Christopher Wilson |
| `merge-descriptors` | 2.0.0 | Copyright (c) Jonathan Ong <me@jongleberry.com><br>Copyright (c) Douglas Christopher Wilson <doug@somethingdoug.com><br>Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com) |
| `mime-db` | 1.54.0 | Copyright (c) 2014 Jonathan Ong <me@jongleberry.com><br>Copyright (c) 2015-2022 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `mime-types` | 3.0.2 | Copyright (c) 2014 Jonathan Ong <me@jongleberry.com><br>Copyright (c) 2015 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `ms` | 2.1.3 | Copyright (c) 2020 Vercel, Inc. |
| `negotiator` | 1.1.0 | Copyright (c) 2012-2014 Federico Romero<br>Copyright (c) 2012-2014 Isaac Z. Schlueter<br>Copyright (c) 2014-2015 Douglas Christopher Wilson |
| `object-assign` | 4.1.1 | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com) |
| `object-inspect` | 1.14.0 | Copyright (c) 2013 James Halliday |
| `on-finished` | 2.4.2 | Copyright (c) 2013 Jonathan Ong <me@jongleberry.com><br>Copyright (c) 2014 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `parseurl` | 1.3.3 | Copyright (c) 2014 Jonathan Ong <me@jongleberry.com><br>Copyright (c) 2014-2017 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `path-key` | 3.1.1 | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com) |
| `path-to-regexp` | 8.4.2 | Copyright (c) 2014 Blake Embrey (hello@blakeembrey.com) |
| `pkce-challenge` | 5.0.2 | Copyright (c) 2019 |
| `proper-lockfile` | 4.1.2 | Copyright (c) 2018 Made With MOXY Lda <hello@moxy.studio> |
| `proxy-addr` | 2.0.8 | Copyright (c) 2014-2016 Douglas Christopher Wilson |
| `range-parser` | 1.3.0 | Copyright (c) 2012-2014 TJ Holowaychuk <tj@vision-media.ca><br>Copyright (c) 2015-2016 Douglas Christopher Wilson <doug@somethingdoug.com |
| `raw-body` | 3.0.2 | Copyright (c) 2013-2014 Jonathan Ong <me@jongleberry.com><br>Copyright (c) 2014-2022 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `require-from-string` | 2.0.2 | Copyright (c) Vsevolod Strukchinsky <floatdrop@gmail.com> (github.com/floatdrop) |
| `retry` | 0.12.0 | Copyright (c) 2011:<br>Tim Koschützki (tim@debuggable.com)<br>Felix Geisendörfer (felix@debuggable.com) |
| `router` | 2.3.0 | Copyright (c) 2013 Roman Shtylman<br>Copyright (c) 2014-2022 Douglas Christopher Wilson |
| `safer-buffer` | 2.1.2 | Copyright (c) 2018 Nikita Skovoroda <chalkerx@gmail.com> |
| `send` | 1.2.1 | Copyright (c) 2012 TJ Holowaychuk<br>Copyright (c) 2014-2022 Douglas Christopher Wilson |
| `serve-static` | 2.2.1 | Copyright (c) 2010 Sencha Inc.<br>Copyright (c) 2011 LearnBoost<br>Copyright (c) 2011 TJ Holowaychuk |
| `shebang-command` | 2.0.0 | Copyright (c) Kevin Mårtensson <kevinmartensson@gmail.com> (github.com/kevva) |
| `shebang-regex` | 3.0.0 | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com) |
| `side-channel` | 1.1.1 | Copyright (c) 2019 Jordan Harband |
| `side-channel-list` | 1.0.1 | Copyright (c) 2024 Jordan Harband |
| `side-channel-map` | 1.0.1 | Copyright (c) 2024 Jordan Harband |
| `side-channel-weakmap` | 1.0.2 | Copyright (c) 2019 Jordan Harband |
| `statuses` | 2.0.2 | Copyright (c) 2014 Jonathan Ong <me@jongleberry.com><br>Copyright (c) 2016 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `toidentifier` | 1.0.1 | Copyright (c) 2016 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `type-is` | 2.1.0 | Copyright (c) 2014 Jonathan Ong <me@jongleberry.com><br>Copyright (c) 2014-2015 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `unpipe` | 1.0.0 | Copyright (c) 2015 Douglas Christopher Wilson <doug@somethingdoug.com> |
| `vary` | 1.1.2 | Copyright (c) 2014-2017 Douglas Christopher Wilson |
| `zod` | 4.6.7 | Copyright (c) 2025 Colin McDonnell |

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### ISC License

| Package | Version | Copyright |
| --- | --- | --- |
| `inherits` | 2.0.4 | Copyright (c) Isaac Z. Schlueter |
| `isexe` | 2.0.0 | Copyright (c) Isaac Z. Schlueter and Contributors |
| `once` | 1.4.0 | Copyright (c) Isaac Z. Schlueter and Contributors |
| `setprototypeof` | 1.2.0 | Copyright (c) 2015, Wes Todd |
| `signal-exit` | 3.0.7 | Copyright (c) 2015, Contributors |
| `which` | 2.0.2 | Copyright (c) Isaac Z. Schlueter and Contributors |
| `wrappy` | 1.0.2 | Copyright (c) Isaac Z. Schlueter and Contributors |
| `zod-to-json-schema` | 3.25.2 | Copyright (c) 2020, Stefan Terdell |

```
Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
```

### BSD-2-Clause

#### `json-schema-typed` 8.0.2

```
BSD 2-Clause License

Original source code is copyright (c) 2019-2025 Remy Rylan
<https://github.com/RemyRylan>

All JSON Schema documentation and descriptions are copyright (c):

2009 [draft-0] IETF Trust <https://www.ietf.org/>, Kris Zyp <kris@sitepen.com>,
and SitePen (USA) <https://www.sitepen.com/>.

2009 [draft-1] IETF Trust <https://www.ietf.org/>, Kris Zyp <kris@sitepen.com>,
and SitePen (USA) <https://www.sitepen.com/>.

2010 [draft-2] IETF Trust <https://www.ietf.org/>, Kris Zyp <kris@sitepen.com>,
and SitePen (USA) <https://www.sitepen.com/>.

2010 [draft-3] IETF Trust <https://www.ietf.org/>, Kris Zyp <kris@sitepen.com>,
Gary Court <gary.court@gmail.com>, and SitePen (USA) <https://www.sitepen.com/>.

2013 [draft-4] IETF Trust <https://www.ietf.org/>), Francis Galiegue
<fgaliegue@gmail.com>, Kris Zyp <kris@sitepen.com>, Gary Court
<gary.court@gmail.com>, and SitePen (USA) <https://www.sitepen.com/>.

2018 [draft-7] IETF Trust <https://www.ietf.org/>, Austin Wright <aaa@bzfx.net>,
Henry Andrews <henry@cloudflare.com>, Geraint Luff <luffgd@gmail.com>, and
Cloudflare, Inc. <https://www.cloudflare.com/>.

2019 [draft-2019-09] IETF Trust <https://www.ietf.org/>, Austin Wright
<aaa@bzfx.net>, Henry Andrews <andrews_henry@yahoo.com>, Ben Hutton
<bh7@sanger.ac.uk>, and Greg Dennis <gregsdennis@yahoo.com>.

2020 [draft-2020-12] IETF Trust <https://www.ietf.org/>, Austin Wright
<aaa@bzfx.net>, Henry Andrews <andrews_henry@yahoo.com>, Ben Hutton
<ben@jsonschema.dev>, and Greg Dennis <gregsdennis@yahoo.com>.

All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### BSD-3-Clause

#### `fast-uri` 3.1.9

```
Copyright (c) 2011-2021, Gary Court until https://github.com/garycourt/uri-js/commit/a1acf730b4bba3f1097c9f52e7d9d3aba8cdcaae
Copyright (c) 2021-present The Fastify team <https://github.com/fastify/fastify#team>
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:
    * Redistributions of source code must retain the above copyright
      notice, this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above copyright
      notice, this list of conditions and the following disclaimer in the
      documentation and/or other materials provided with the distribution.
    * The names of any contributors may not be used to endorse or promote
      products derived from this software without specific prior written
      permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDERS AND CONTRIBUTORS BE LIABLE FOR ANY
DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

                                  *   *   *

The complete list of contributors can be found at:
- https://github.com/garycourt/uri-js/graphs/contributors
```

#### `qs` 6.17.1

```
BSD 3-Clause License

Copyright (c) 2014, Nathan LaFreniere and other [contributors](https://github.com/ljharb/qs/graphs/contributors)
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### BlueOak-1.0.0

#### `graceful-fs` 4.2.12

```
# Blue Oak Model License

Version 1.0.0

## Purpose

This license gives everyone as much permission to work with
this software as possible, while protecting contributors
from liability.

## Acceptance

In order to receive this license, you must agree to its
rules.  The rules of this license are both obligations
under that agreement and conditions to your license.
You must not do anything with this software that triggers
a rule that you cannot or will not follow.

## Copyright

Each contributor licenses you to do everything with this
software that would otherwise infringe that contributor's
copyright in it.

## Notices

You must ensure that everyone who gets a copy of
any part of this software from you, with or without
changes, also gets the text of this license or a link to
<https://blueoakcouncil.org/license/1.0.0>.

## Excuse

If anyone notifies you in writing that you have not
complied with [Notices](#notices), you can keep your
license by taking all practical steps to comply within 30
days after the notice.  If you do not do so, your license
ends immediately.

## Patent

Each contributor licenses you to do everything with this
software that would otherwise infringe any patent claims
they can license or become able to license.

## Reliability

No contributor can revoke this license.

## No Liability

***As far as the law allows, this software comes as is,
without any warranty or condition, and no contributor
will be liable to anyone for any damages related to this
software or this license, under any kind of legal claim.***
```

