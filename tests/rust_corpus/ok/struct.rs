#[derive(Debug, Clone)]
struct P{ x:i32, y:i32 }
impl P{ fn new(x:i32,y:i32)->P{ P{x,y} } fn sum(&self)->i32{ self.x+self.y } fn bump(&mut self){ self.x+=1; } }
fn main(){ let mut p=P::new(1,2); p.bump(); println!("{:?} {}", p, p.sum()); let q=p.clone(); println!("{:?}", q); }