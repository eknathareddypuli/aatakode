use std::fmt;
struct T(i32);
impl fmt::Display for T{ fn fmt(&self,f:&mut fmt::Formatter)->fmt::Result{ write!(f,"<{}>",self.0) } }
fn main(){ let t=T(5); println!("{} {}", t, t.to_string()); }