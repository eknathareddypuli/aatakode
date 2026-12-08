trait Area{ fn area(&self)->f64; fn name(&self)->String{ String::from("shape") } }
struct Sq(f64);
impl Area for Sq{ fn area(&self)->f64{ self.0*self.0 } }
fn main(){ let s=Sq(3.0); println!("{} {}", s.name(), s.area()); }