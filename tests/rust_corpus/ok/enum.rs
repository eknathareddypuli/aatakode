#[derive(Debug)]
enum Shape{ Circle(f64), Rect(f64,f64), Unit }
fn area(s:&Shape)->f64{ match s{ Shape::Circle(r)=>3.0*r*r, Shape::Rect(w,h)=>w*h, Shape::Unit=>1.0 } }
fn main(){ let v=vec![Shape::Circle(2.0),Shape::Rect(2.0,3.0),Shape::Unit]; for s in &v{ println!("{:?} {}", s, area(s)); } }