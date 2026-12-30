# Sprite cáo chibi của Trợ lý AI

## Bộ chuyển động 4×2 — 30/12/2026

`mascot-locomotion.png` và `mascot-acrobatics.png`: RGBA 2048×1024, mỗi ô
512×512; 16 frame độc lập, cùng tỷ lệ và neo đáy–giữa. Tạo bằng built-in imagegen
với alpha trực tiếp, rồi chuẩn hóa lưới và khử màu viền bán trong suốt. Không
đưa bóng nền vào ảnh. Bốn PNG trạng thái AI bên dưới vẫn giữ nguyên.

Prompt chung (reference: mascot-idle.png; transparent_background=true):

> Production 2D sprite sheet for the EXACT SAME original chibi fox in the reference: orange-gold fur, cream muzzle/ear interiors/tail tip, cyan-blue eyes, navy royal-blue hooded tech-student jacket with gold piping and diamond clasps, white shirt, navy trousers, blue/gold/white sneakers. Match face, head/body ratio, fur tufts, outfit and single fluffy tail in every frame. Clean dark cel-shaded anime game outlines, sharp full-body silhouettes. This is ACTUAL articulated animation, not repeated static copies: limbs and tail must progress visibly. All sprites face SCREEN RIGHT in side/three-quarter profile. Exactly EIGHT sprites arranged in an exact 4-COLUMN by 2-ROW grid on a wide 2:1 canvas, preferably 2048x1024. Equal cells, consistent character scale, head size and bottom-center anchor, ample gutter margins. Ground-contact feet at the SAME baseline near the bottom of every cell; do not draw a ground line. No sprite touching cell boundaries. Genuine fully transparent background, no white matte/fringe, preserve opaque cream/white foreground. No labels, text, numerals, panel borders, background, ground shadows or props. Only one fox per cell, no duplicates outside grid. Reference is CHARACTER DESIGN ONLY; create the described distinct poses.

Prompt bổ sung sheet locomotion:

> Sheet A — locomotion. TOP ROW, left to right: four chronological frames of a seamless run cycle facing right. 1 right-leading foot extended forward with opposite leg stretched behind and opposing arm swing; 2 passing pose with legs gathering under body, arms swapping, tail lifted; 3 opposite leading foot extended, back leg pushing off, opposite arm swing; 4 airborne recovery pose, both knees flexed, arms ready to repeat frame1, tail trailing. Maintain identical body size. BOTTOM ROW left to right: 1 relaxed standing idle eyes open and tail low; 2 same standing idle, eyelids closed in a blink, tail lifted to a slightly different curve; 3 sitting resting on haunches, knees bent, hands near lap, half-closed relaxed eyes, tail curled behind; 4 same sitting position with eyes closed and tail curved the other way. The last two are clearly seated poses, NOT standing. Exactly 4 columns and 2 rows.

Prompt bổ sung sheet acrobatics:

> Sheet B — acrobatics. TOP ROW left to right: 1 crouch deeply, knees bent and arms back preparing to jump; 2 extend legs, raise both arms reaching up in a rising jump; 3 falling pose with both ears and tail lifting upward from air resistance, paws spread and legs ready to land; 4 landing crouch with deeply flexed knees, hands forward for balance. All face right. BOTTOM ROW left to right: 1 wall-climbing side profile facing right, right paw reaches up and left foot pushes against an INVISIBLE vertical wall on the cell's right side; 2 alternate climb phase with left paw reaching up and right knee raised, clearly alternate limbs; 3 hanging from an invisible right edge by both paws overhead, knees bent, glancing outward; 4 hanging by one paw from the same invisible right edge while the free paw waves toward the viewer, gentle smile. Do NOT draw the wall, edge or ropes. Same head size and body proportions as all other poses. Exactly 4 columns and 2 rows.

## Bộ trạng thái AI 2×2

Nguồn: sprite sheet 2×2 xanh–vàng đã tạo trong cuộc hội thoại Project Design UEF,
theo yêu cầu dùng chính ảnh đó của chủ dự án (30/12/2026). Dùng chế độ chỉnh ảnh
của imagegen để tách nền trong suốt, giữ bốn tư thế và các phần lông trắng.
Sau đó cắt theo góc của lưới và căn giữa trên cùng canvas RGBA 768×768, cùng
hệ số tỷ lệ, có khoảng đệm. Không có bóng sàn trong PNG; component dựng bóng
tiếp xúc riêng bằng SVG/token hiện có.

| Tệp | Góc ảnh gốc | Trạng thái hiện hành |
| --- | --- | --- |
| mascot-idle.png | Trên trái | idle |
| mascot-thinking.png | Trên phải | processing |
| mascot-happy.png | Dưới trái | complete |
| mascot-alert.png | Dưới phải | warning, error |

`InteractiveMascot.tsx` nạp sẵn và decode cả bốn ảnh, giữ các lớp ảnh mounted để
chuyển trạng thái bằng opacity. SVG image dùng `preserveAspectRatio="xMidYMid meet"`
và CSS `object-fit: contain`. Hook ánh nhìn/toạ độ và máy trạng thái hội thoại
được giữ nguyên; thay biến đổi mắt/đầu riêng bằng nghiêng nhẹ toàn sprite.
Reduced motion tiếp tục tắt các chuyển động.

Prompt tách nền (built-in imagegen, `transparent_background: true`):

> Edit target: the provided existing 2x2 chibi fox sprite sheet. Perform BACKGROUND EXTRACTION ONLY. Remove every white background area to genuine alpha transparency, including white background gaps between limbs and the tail. Preserve the original four fox sprites and their existing exact design, colors, expressions, poses, outlines, accessories and markings. Preserve white/cream fur, white shirt, shoe highlights, eye highlights and all other WHITE PARTS OF THE CHARACTERS as opaque foreground; these are not background. Keep the blue holographic book in the top-right, the golden sparkle motifs in the bottom-left, and golden exclamation symbol in the bottom-right. Do not redraw, stylize, replace, recolor or invent any part. Keep the SAME square canvas, the SAME 2-by-2 cell arrangement and the SAME relative placement and scale of every sprite as the input. Do not crop any ear, tail, foot, sparkle or exclamation mark. Preserve each entire silhouette. No floor shadows. No additional glow on the background, no new objects, no text, no gridlines, no checkerboard baked into image. Output a transparent RGBA PNG sprite sheet with all four original poses.
