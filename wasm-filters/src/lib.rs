use wasm_bindgen::prelude::*;
use std::cell::RefCell;

thread_local! {
    static TEMP_BUFFER: RefCell<Vec<u8>> = RefCell::new(Vec::new());
}

fn ensure_buffer_size(size: usize) {
    TEMP_BUFFER.with(|buffer| {
        let mut buffer = buffer.borrow_mut();
        if buffer.len() < size {
            buffer.resize(size, 0);
        }
    });
}

#[wasm_bindgen]
pub fn grayscale(data: &mut [u8], _width: u32, _height: u32) {
    for i in (0..data.len()).step_by(4) {
        let r = data[i] as f32;
        let g = data[i + 1] as f32;
        let b = data[i + 2] as f32;
        let gray = (0.299 * r + 0.587 * g + 0.114 * b) as u8;
        data[i] = gray;
        data[i + 1] = gray;
        data[i + 2] = gray;
    }
}

#[wasm_bindgen]
pub fn invert(data: &mut [u8], _width: u32, _height: u32) {
    for i in (0..data.len()).step_by(4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
    }
}

#[wasm_bindgen]
pub fn edge_detection(data: &mut [u8], width: u32, height: u32) {
    let len = data.len();
    ensure_buffer_size(len);

    TEMP_BUFFER.with(|buffer| {
        let mut temp = buffer.borrow_mut();
        temp[..len].copy_from_slice(data);

        let kernel_x = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
        let kernel_y = [-1, -2, -1, 0, 0, 0, 1, 2, 1];

        let width_usize = width as usize;
        for y in 1..height - 1 {
            let y_usize = y as usize;
            for x in 1..width - 1 {
                let mut sum_r_x = 0;
                let mut sum_g_x = 0;
                let mut sum_b_x = 0;
                let mut sum_r_y = 0;
                let mut sum_g_y = 0;
                let mut sum_b_y = 0;

                for ky in -1..=1 {
                    let ky_usize = (ky + 1) as usize;
                    let pixel_y = y_usize.wrapping_add(ky as usize);
                    for kx in -1..=1 {
                        let kx_usize = (kx + 1) as usize;
                        let pixel_x = (x as i32 + kx) as usize;
                        let idx = (pixel_y * width_usize + pixel_x) * 4;
                        let kernel_idx = ky_usize * 3 + kx_usize;

                        sum_r_x += temp[idx] as i32 * kernel_x[kernel_idx];
                        sum_g_x += temp[idx + 1] as i32 * kernel_x[kernel_idx];
                        sum_b_x += temp[idx + 2] as i32 * kernel_x[kernel_idx];

                        sum_r_y += temp[idx] as i32 * kernel_y[kernel_idx];
                        sum_g_y += temp[idx + 1] as i32 * kernel_y[kernel_idx];
                        sum_b_y += temp[idx + 2] as i32 * kernel_y[kernel_idx];
                    }
                }

                let idx = (y_usize * width_usize + x as usize) * 4;
                data[idx] = ((sum_r_x * sum_r_x + sum_r_y * sum_r_y) as f32).sqrt().min(255.0) as u8;
                data[idx + 1] = ((sum_g_x * sum_g_x + sum_g_y * sum_g_y) as f32).sqrt().min(255.0) as u8;
                data[idx + 2] = ((sum_b_x * sum_b_x + sum_b_y * sum_b_y) as f32).sqrt().min(255.0) as u8;
            }
        }
    });
}

#[wasm_bindgen]
pub fn sepia(data: &mut [u8], _width: u32, _height: u32) {
    for i in (0..data.len()).step_by(4) {
        let r = data[i] as f32;
        let g = data[i + 1] as f32;
        let b = data[i + 2] as f32;

        let new_r = (0.393 * r + 0.769 * g + 0.189 * b).min(255.0) as u8;
        let new_g = (0.349 * r + 0.686 * g + 0.168 * b).min(255.0) as u8;
        let new_b = (0.272 * r + 0.534 * g + 0.131 * b).min(255.0) as u8;

        data[i] = new_r;
        data[i + 1] = new_g;
        data[i + 2] = new_b;
    }
}

#[wasm_bindgen]
pub fn blur(data: &mut [u8], width: u32, height: u32) {
    let len = data.len();
    ensure_buffer_size(len);

    TEMP_BUFFER.with(|buffer| {
        let mut temp = buffer.borrow_mut();
        temp[..len].copy_from_slice(data);

        let kernel = [1, 2, 1, 2, 4, 2, 1, 2, 1];
        let kernel_sum = 16;

        let width_usize = width as usize;
        for y in 1..height - 1 {
            let y_usize = y as usize;
            for x in 1..width - 1 {
                let mut sum_r = 0;
                let mut sum_g = 0;
                let mut sum_b = 0;

                for ky in -1..=1 {
                    let ky_usize = (ky + 1) as usize;
                    let pixel_y = y_usize.wrapping_add(ky as usize);
                    for kx in -1..=1 {
                        let kx_usize = (kx + 1) as usize;
                        let pixel_x = (x as i32 + kx) as usize;
                        let idx = (pixel_y * width_usize + pixel_x) * 4;
                        let kernel_idx = ky_usize * 3 + kx_usize;

                        sum_r += temp[idx] as i32 * kernel[kernel_idx];
                        sum_g += temp[idx + 1] as i32 * kernel[kernel_idx];
                        sum_b += temp[idx + 2] as i32 * kernel[kernel_idx];
                    }
                }

                let idx = (y_usize * width_usize + x as usize) * 4;
                data[idx] = (sum_r / kernel_sum) as u8;
                data[idx + 1] = (sum_g / kernel_sum) as u8;
                data[idx + 2] = (sum_b / kernel_sum) as u8;
            }
        }
    });
}

#[wasm_bindgen]
pub fn free_temp_buffer() {
    TEMP_BUFFER.with(|buffer| {
        buffer.borrow_mut().clear();
        buffer.borrow_mut().shrink_to_fit();
    });
}
