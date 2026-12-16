use serde::Deserialize;

#[derive(Clone, Deserialize)]
pub struct MlpLayer {
    pub w: Vec<Vec<f64>>,
    pub b: Vec<f64>,
}

/// Fast zero-dependency ReLU Multi-Layer Perceptron inference engine in Rust.
#[derive(Clone, Deserialize)]
pub struct MlpModel {
    pub x_mean: Vec<f64>,
    pub x_std: Vec<f64>,
    pub layers: Vec<MlpLayer>,
}

impl MlpModel {
    pub fn predict(&self, input: &[f64]) -> Vec<f64> {
        let mut h: Vec<f64> = input
            .iter()
            .enumerate()
            .map(|(i, &v)| {
                let m = self.x_mean.get(i).copied().unwrap_or(0.0);
                let s = self.x_std.get(i).copied().unwrap_or(1.0);
                (v - m) / s
            })
            .collect();

        let last = self.layers.len().saturating_sub(1);
        for (li, layer) in self.layers.iter().enumerate() {
            let out_dim = layer.b.len();
            let mut next = vec![0.0; out_dim];
            for j in 0..out_dim {
                let mut sum = layer.b[j];
                for (i, &hi) in h.iter().enumerate() {
                    sum += hi * layer.w[i][j];
                }
                next[j] = if li < last { sum.max(0.0) } else { sum };
            }
            h = next;
        }
        h
    }
}
