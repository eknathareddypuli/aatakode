trait Speak{ fn say(&self)->String; }
struct Dog; struct Cat;
impl Speak for Dog{ fn say(&self)->String{ String::from("woof") } }
impl Speak for Cat{ fn say(&self)->String{ String::from("meow") } }
fn main(){ let a:Vec<Box<dyn Speak>>=vec![Box::new(Dog),Box::new(Cat)]; for x in a.iter(){ println!("{}", x.say()); } }