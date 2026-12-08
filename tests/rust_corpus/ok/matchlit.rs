fn cls(n:i32)->&'static str{ match n{ 0=>"zero", 1|2=>"small", 3..=9=>"mid", x if x<0=>"neg", _=>"big" } }
fn main(){ for n in [0,2,5,-3,100]{ println!("{}", cls(n)); } }