# deepagent.db 探测

size 159744
head32 2ab8fe9f950b7d31803bcac3ea5cee4610000202504020205a796c9b9e32585e

| 尝试 | 结果 |
|---|---|
| zlib(whole) | fail Error -3 while decompressing data: incor |
| lzma(whole) | fail Input format not supported by decoder |
| bz2(whole) | fail Invalid data stream |
| has SQLite header | False |
| entropy | 7.999 |
| size mod 4096 | 0 |
| size mod 1024 | 0 |

## head 256 hex
```
000000  2ab8fe9f950b7d31803bcac3ea5cee4610000202504020205a796c9b9e32585e  *.....}1.;...\.F....P@  Zyl..2X^
000020  ce4ad262d9097f9e6b9d605c64eb916f2208e4cfa20946edde21d2be2552c593  .J.b....k.`\d..o".....F..!..%R..
000040  e3e764dd4e38646faada65746bbc824601c9e3c114e73753de8a600c0d195f3e  ..d.N8do..etk..F......7S..`..._>
000060  b9a9aa4e5bb71bfb35725bc069435363dec05b339fc1191ad9737bf05f57a0ed  ...N[...5r[.iCSc..[3.....s{._W..
000080  63c40486f0021f56c4497f16d72005803da495c58c73d6571434af27a7060f5b  c......V.I... ..=....s.W.4.'...[
0000a0  3b5e7523c8b9fb9ffc160f5656fc05e877003a926f83e986b858149d39be60a1  ;^u#.......VV...w.:.o....X..9.`.
0000c0  64ca1a47ed1c312d5813da633250456a9d613041a36b3820969888e477bd5b0e  d..G..1-X..c2PEj.a0A.k8 ....w.[.
0000e0  ae7a503eeede6d1682bea2acaf1f015736beb3c601868695a9029287c8febb82  .zP>..m........W6...............
```
