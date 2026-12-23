# BEDAG — Better Default Account Google

Copyright (c) 2026 [Gilad Feldman](https://github.com/giladfeldman) and BEDAG contributors.

Licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only). The parts that
come from the upstream projects below stay under the BSD 3-Clause licence reproduced here.

## Upstream projects (attribution required)

BEDAG is a derivative work. We thank the original authors:

| Project | Copyright | Repository |
|---------|-----------|------------|
| **DefaultWTF / default.wtf** | Copyright (c) 2021 **Uptech** | [uptechteam/default.wtf](https://github.com/uptechteam/default.wtf) |
| **Profiles / MV3 rewrite** | Copyright (c) 2026 **diegomarzaa** | [diegomarzaa/default.wtf](https://github.com/diegomarzaa/default.wtf) |

Original product site: [default.wtf](https://www.default.wtf/)

### Upstream licence (BSD 3-Clause)

This notice must be kept in every copy, in source and in the packaged add-on.

```text
BSD 3-Clause License

Copyright (c) 2021, Uptech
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

## What BEDAG adds

Firefox-focused maintenance and features on top of that lineage, including:

- Profiles with inheritance, import/export, and legacy v1.14 JSON support
- Reliable Google account detection via in-tab `ListAccounts` (session cookies)
- Maps and other `google.com/*` path redirects, rule specificity fixes, updated service URLs
- Separate extension ID from the official Mozilla add-on (can install alongside; only one should be enabled)
- Scrollable popup UI, conflict warnings, and migration documentation

See [CHANGELOG.md](CHANGELOG.md) and [docs/ATTRIBUTION.md](docs/ATTRIBUTION.md) for detail.

## Trademarks

BEDAG is not affiliated with, endorsed by, or maintained by Uptech, Sommo, Mozilla, or Google.

Google™ and related product names are trademarks of Google LLC.
