fn fact(n:u64)->u64{ if n==0 {1} else {n*fact(n-1)} }
fn pow(b:u64,e:u32)->u64{ (0..e).fold(1,|a,_| a*b) }
fn main(){ println!("{} {}", fact(10), pow(2,16)); }