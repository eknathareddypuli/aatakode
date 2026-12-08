#[derive(Debug,Clone)]
struct U{ name:String, age:u32 }
fn main(){ let mut v=vec![U{name:"b".to_string(),age:30},U{name:"a".to_string(),age:25}]; v.sort_by(|x,y| x.age.cmp(&y.age)); println!("{:?}", v); v.sort_by_key(|u| u.name.clone()); println!("{}", v[0].name); }