# Solar English Coach

App web (PWA) luyện nghe, nói và phản xạ tiếng Anh kỹ thuật. Dùng React, TypeScript và Vite, không cần máy chủ.

Nhân vật, dự án và tình huống đều là giả định. Các bài học chỉ để luyện tiếng Anh, không thay thế quy trình kỹ thuật hay an toàn.

## Chạy trên máy tính

    npm install
    npm run dev

Để thử bản hoàn chỉnh, gồm cả chế độ offline:

    npm run build
    npm run preview

## Thêm bài học

1. Tạo `src/lessons/dayNN.json` theo mẫu `day01.json`. Mỗi `id` chỉ được dùng một lần.
2. Tạo audio theo hướng dẫn ở đầu file `scripts/make_audio.py`.
3. Chạy `npm run build`.

## Dữ liệu

Tiến độ, sổ câu và bản ghi âm chỉ lưu trong trình duyệt của người học. Giọng đọc được tạo bằng Kokoro-82M (Apache 2.0).
