fn parse(s:&str)->Result<i32,String>{ match s.parse::<i32>(){ Ok(n)=>Ok(n), Err(_)=>Err(format!("bad {}", s)) } }
fn run()->Result<i32,String>{ let a=parse("4")?; let b=parse("x")?; Ok(a+b) }
fn main(){ println!("{:?}", run()); println!("{:?}", parse("9")); }