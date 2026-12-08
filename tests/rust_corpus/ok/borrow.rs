fn len(s:&String)->usize{ s.len() }
fn add(v:&mut Vec<i32>){ v.push(1); }
fn main(){ let s=String::from("abc"); println!("{}", len(&s)); let mut v=Vec::new(); add(&mut v); add(&mut v); println!("{:?}", v); }