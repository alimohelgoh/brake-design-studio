# Third-party notices

## ASU Racing Team brake system model

The calculation engine (`src/engine.js`) is based in part on the brake system model of the Ain Shams University Racing Team (ASURT), published as "ASU Racing Team Brake System Development" on MATLAB Central File Exchange (submission 53224, https://www.mathworks.com/matlabcentral/fileexchange/53224-asu-racing-team-brake-system-development), and on the accompanying paper:

> Barakat M. ASURT Formula Student brake design. SAE Int J Passeng Cars Mech Syst. 2014;7(4):1274–86. https://doi.org/10.4271/2014-01-2487

That model is used under the BSD 3-clause licence of its File Exchange submission:

Copyright (c) 2015, Mohamed (ASU Racing Team), author of MATLAB Central File Exchange submission 53224.
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

## Electron and Chromium

The desktop build uses Electron, which includes Chromium, under their own open-source licences. They are not part of this repository; `npm install` downloads them.
